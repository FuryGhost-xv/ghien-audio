import { describe, expect, it, vi } from 'vitest';
import { createVoicePcm, speechProviderStatus, type SpeechConfig } from '../../features/production/server/speech';
import { translateToVietnamese, translationProviderStatus } from '../../features/production/server/translation';

const azureVoice = 'azure:vi-VN-HoaiMyNeural';
const googleVoice = 'google:vi-VN-Wavenet-A';
const geminiVoice = 'gemini:Charon';
const speechifyVoice = 'speechify:thanh-diep';
const speechConfig = {
  azureSpeechKey: 'azure-test', azureSpeechRegion: 'southeastasia',
  googleTtsApiKey: 'google-test', geminiTtsApiKey: 'gemini-test',
  speechifyApiKey: 'speechify-test',
};

// Independent RIFF fixture, optionally containing an odd-sized metadata chunk.
function waveFixture(extraChunk = false) {
  const bytes = new Uint8Array(extraChunk ? 60 : 48);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, value: string) => bytes.set(new TextEncoder().encode(value), offset);
  text(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); text(8, 'WAVE');
  text(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, 1, true); view.setUint32(24, 24000, true); view.setUint32(28, 48000, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  if (extraChunk) { text(36, 'JUNK'); view.setUint32(40, 3, true); bytes.set([8, 9, 10], 44); }
  const dataOffset = extraChunk ? 48 : 36;
  text(dataOffset, 'data'); view.setUint32(dataOffset + 4, 4, true); bytes.set([1, 2, 3, 4], dataOffset + 8);
  return bytes;
}

function googleAudio(bytes: Uint8Array) {
  return new Response(JSON.stringify({ audioContent: Buffer.from(bytes).toString('base64') }));
}

function geminiAudio(bytes: Uint8Array) {
  return new Response(JSON.stringify({ candidates: [{
    finishReason: 'STOP',
    content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: Buffer.from(bytes).toString('base64') } }] },
  }] }));
}

function speechifyAudio(bytes: Uint8Array) {
  return Response.json({ audio_data: Buffer.from(bytes).toString('base64'), audio_format: 'wav', output_format: 'wav_24000' });
}

describe('Groq và Gemini translation adapter', () => {
  it('gửi yêu cầu tới Qwen 3.8 qua Groq', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: 'Bản dịch.' } }],
    })));
    await expect(translateToVietnamese({ groqApiKey: 'groq-key', fetcher }, 'groq', '原文', 'Tiếng Trung')).resolves.toBe('Bản dịch.');
    expect(String(fetcher.mock.calls[0]?.[0])).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body)).model).toBe('qwen/qwen3.8-27b');
  });

  it('gửi cùng định dạng yêu cầu tới Gemini', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: 'Bản dịch Gemini.' } }],
    })));
    await expect(translateToVietnamese({ geminiApiKey: 'gemini-key', fetcher }, 'gemini', '原文', 'Tiếng Trung')).resolves.toBe('Bản dịch Gemini.');
    expect(String(fetcher.mock.calls[0]?.[0])).toBe('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
    expect(fetcher.mock.calls[0]?.[1]?.headers).toMatchObject({ Authorization: 'Bearer gemini-key', 'x-goog-api-client': 'ghien-audio/1.0' });
  });

  it('chỉ báo sẵn sàng cho nhà cung cấp có khóa', () => {
    expect(translationProviderStatus({ groqApiKey: 'key' })).toEqual({ groq: true, gemini: false });
    expect(translationProviderStatus({ geminiApiKey: 'key' })).toEqual({ groq: false, gemini: true });
  });

  it('không gọi mạng khi nhà cung cấp được chọn chưa có khóa', async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(translateToVietnamese({ fetcher }, 'gemini', 'Source', 'Tiếng Anh')).rejects.toThrow('Chưa cấu hình Gemini');
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe('SpeechifyAI adapter', () => {
  it.each(['thanh-diep', 'lam', 'ngon', 'an-nhien'])('gửi đúng giọng %s, văn bản literal và WAV 24 kHz', async name => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(speechifyAudio(waveFixture(true)));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, '<break/> & "Xin chào"', 'speechify:' + name))
      .resolves.toEqual(new Uint8Array([1, 2, 3, 4]));
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe('https://api.speechify.ai/v1/audio/speech');
    expect(init).toMatchObject({ method: 'POST', redirect: 'manual' });
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer speechify-test');
    expect(new Headers(init?.headers).get('Speechify-Version')).toBe('2026-09-30');
    expect(JSON.parse(String(init?.body))).toEqual({
      input: '<speak>&lt;break/&gt; &amp; &quot;Xin chào&quot;</speak>',
      voice_id: name, model: 'simba-3.5', language: 'vi-VN', output_format: 'wav_24000',
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it.each(['', '   ', 'a'.repeat(2001)])('chặn đầu vào rỗng hoặc quá dài trước khi gọi API', async input => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(createVoicePcm({ ...speechConfig, fetcher }, input, speechifyVoice)).rejects.toMatchObject({ status: 400 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('đếm Unicode code points, không cắt đôi ký tự surrogate', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(speechifyAudio(waveFixture()));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, '😀'.repeat(2000), speechifyVoice)).resolves.toHaveLength(4);
  });

  it.each([402, 401, 403, 500])('lỗi HTTP %s không lộ key hoặc tự gọi lại', async status => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('speechify-test private upstream', { status }));
    const error = await createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', speechifyVoice).catch(error => error);
    expect(error.status).toBe(status === 402 ? 402 : 502);
    expect(error.message).not.toContain('speechify-test');
    expect(error.message).not.toContain('private upstream');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it.each([
    {}, { audio_data: 'bad', audio_format: 'wav', output_format: 'wav_24000' },
    { audio_data: Buffer.from(waveFixture()).toString('base64'), audio_format: 'mp3', output_format: 'mp3_24000_128' },
    { audio_data: Buffer.from(waveFixture()).toString('base64'), audio_format: 'wav', output_format: 'wav_48000' },
    { audio_data: Buffer.from(waveFixture()).toString('base64'), audio_format: 'wav', output_format: null },
  ])('từ chối payload audio không hợp lệ', async payload => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json(payload));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', speechifyVoice)).rejects.toMatchObject({ status: 502 });
  });

  it('chấp nhận thiếu metadata output_format khi WAV thực tế đúng định dạng', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      audio_data: Buffer.from(waveFixture(true)).toString('base64'), audio_format: 'wav',
    }));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', speechifyVoice))
      .resolves.toEqual(new Uint8Array([1, 2, 3, 4]));
  });

  it.each([false, true])('Speechify nhận RIFF streaming chưa biết độ dài; data cũng chưa biết: %s', async unknownData => {
    const bytes = waveFixture(true);
    const view = new DataView(bytes.buffer);
    view.setUint32(4, 0xffffffff, true);
    if (unknownData) view.setUint32(52, 0xffffffff, true);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(speechifyAudio(bytes));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', speechifyVoice))
      .resolves.toEqual(new Uint8Array([1, 2, 3, 4]));
  });

  it.each<[string, number, number]>([
    ['stereo', 22, 2], ['32 bit', 34, 32], ['không phải PCM', 20, 3],
  ])('RIFF streaming vẫn từ chối định dạng %s', async (_label, offset, value) => {
    const bytes = waveFixture();
    const view = new DataView(bytes.buffer);
    view.setUint32(4, 0xffffffff, true);
    view.setUint32(40, 0xffffffff, true);
    view.setUint16(offset, value, true);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(speechifyAudio(bytes));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', speechifyVoice))
      .rejects.toMatchObject({ status: 502 });
  });

  it.each([googleVoice, geminiVoice])('không chấp nhận RIFF streaming cho dịch vụ khác: %s', async voice => {
    const bytes = waveFixture();
    new DataView(bytes.buffer).setUint32(4, 0xffffffff, true);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      voice === googleVoice ? googleAudio(bytes) : geminiAudio(bytes),
    );
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', voice))
      .rejects.toMatchObject({ status: 502 });
  });

  it('không chấp nhận data chưa biết độ dài khi RIFF đã khai báo độ dài', async () => {
    const bytes = waveFixture();
    new DataView(bytes.buffer).setUint32(40, 0xffffffff, true);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(speechifyAudio(bytes));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', speechifyVoice))
      .rejects.toMatchObject({ status: 502 });
  });

  it('không dùng sentinel để bỏ qua độ dài fmt không hợp lệ', async () => {
    const bytes = waveFixture();
    const view = new DataView(bytes.buffer);
    view.setUint32(4, 0xffffffff, true);
    view.setUint32(16, 0xffffffff, true);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(speechifyAudio(bytes));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', speechifyVoice))
      .rejects.toMatchObject({ status: 502 });
  });

  it.each([0, 2])('RIFF chưa biết độ dài vẫn từ chối data khai báo vượt phần thân; cắt thêm %s byte', async removed => {
    const bytes = waveFixture().slice(0, 48 - removed);
    const view = new DataView(bytes.buffer);
    view.setUint32(4, 0xffffffff, true);
    view.setUint32(40, removed ? 4 : 6, true);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(speechifyAudio(bytes));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', speechifyVoice))
      .rejects.toMatchObject({ status: 502 });
  });

  it.each([22050, 48000])('từ chối WAV có sample rate %s thay vì ghép sai tốc độ', async rate => {
    const bytes = waveFixture();
    new DataView(bytes.buffer).setUint32(24, rate, true);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(speechifyAudio(bytes));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', speechifyVoice)).rejects.toMatchObject({ status: 502 });
  });
});

describe('Azure Speech, Google Cloud TTS và Gemini TTS adapter', () => {
  it('Azure gửi SSML đã escape và nhận raw PCM 24 kHz', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(new Uint8Array([1, 2, 3, 4])));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, `<voice name="evil">A & B's</voice>`, azureVoice)).resolves.toEqual(new Uint8Array([1, 2, 3, 4]));
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[0]).toBe('https://southeastasia.tts.speech.microsoft.com/cognitiveservices/v1');
    const init = fetcher.mock.calls[0]?.[1];
    expect(init).toMatchObject({ method: 'POST', redirect: 'manual' });
    const headers = new Headers(init?.headers);
    expect(headers.get('Ocp-Apim-Subscription-Key')).toBe('azure-test');
    expect(headers.get('X-Microsoft-OutputFormat')).toBe('raw-24khz-16bit-mono-pcm');
    expect(headers.get('Content-Type')).toContain('application/ssml+xml');
    const ssml = String(init?.body);
    expect(ssml).toContain('xmlns="http://www.w3.org/2001/10/synthesis"');
    expect(ssml).toContain('name="vi-VN-HoaiMyNeural"');
    expect(ssml).toContain('&lt;voice name=&quot;evil&quot;&gt;A &amp; B');
    expect(ssml).not.toContain('<voice name="evil">');
    expect(ssml).not.toContain("B's");
  });

  it.each([false, true])('Google lấy đúng PCM từ WAV, có metadata chunk: %s', async extraChunk => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(googleAudio(waveFixture(extraChunk)));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào.', googleVoice)).resolves.toEqual(new Uint8Array([1, 2, 3, 4]));
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[0]).toBe('https://texttospeech.googleapis.com/v1/text:synthesize');
    const init = fetcher.mock.calls[0]?.[1];
    expect(init).toMatchObject({ method: 'POST', redirect: 'manual' });
    expect(new Headers(init?.headers).get('x-goog-api-key')).toBe('google-test');
    expect(JSON.parse(String(init?.body))).toEqual({
      input: { text: 'Xin chào.' }, voice: { languageCode: 'vi-VN', name: 'vi-VN-Wavenet-A' },
      audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 24000 },
    });
  });

  it.each(['Charon', 'Puck', 'Kore', 'Aoede'])('Gemini gửi nguyên văn và chọn đúng giọng %s, lấy PCM từ WAV', async voiceName => {
    const input = 'Người lữ khách nói: "Xin chào!"\n\nGió vẫn thổi qua hàng cây.';
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(geminiAudio(waveFixture(true)));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, input, 'gemini:' + voiceName))
      .resolves.toEqual(new Uint8Array([1, 2, 3, 4]));
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[0]).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent');
    const init = fetcher.mock.calls[0]?.[1];
    expect(init).toMatchObject({ method: 'POST', redirect: 'manual' });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(new Headers(init?.headers).get('x-goog-api-key')).toBe('gemini-test');
    const body = JSON.parse(String(init?.body));
    expect(body.contents).toEqual([{ role: 'user', parts: [{
      text: input, speechMetadata: { style: expect.any(String) },
    }] }]);
    const style = body.contents[0].parts[0].speechMetadata.style;
    expect(style).toMatch(/tiếng Việt/i);
    expect(style).not.toContain(input);
    expect(body.generationConfig).toEqual({
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
    });
  });

  it('trạng thái cấu hình độc lập giữa ba dịch vụ, Azure cần region hợp lệ', () => {
    expect(speechProviderStatus({})).toEqual({ azure: false, google: false, gemini: false, speechify: false });
    expect(speechProviderStatus({ azureSpeechKey: 'key' })).toEqual({ azure: false, google: false, gemini: false, speechify: false });
    expect(speechProviderStatus({ azureSpeechKey: 'key', azureSpeechRegion: 'southeastasia' })).toEqual({ azure: true, google: false, gemini: false, speechify: false });
    expect(speechProviderStatus({ googleTtsApiKey: 'key' })).toEqual({ azure: false, google: true, gemini: false, speechify: false });
    expect(speechProviderStatus({ geminiTtsApiKey: 'key' })).toEqual({ azure: false, google: false, gemini: true, speechify: false });
    expect(speechProviderStatus({ geminiTtsApiKey: '  ' })).toEqual({ azure: false, google: false, gemini: false, speechify: false });
    expect(speechProviderStatus({ speechifyApiKey: 'key' })).toEqual({ azure: false, google: false, gemini: false, speechify: true });
    expect(speechProviderStatus(speechConfig)).toEqual({ azure: true, google: true, gemini: true, speechify: true });
  });

  it.each([
    [azureVoice, {}], [azureVoice, { azureSpeechKey: 'key' }], [azureVoice, { azureSpeechRegion: 'southeastasia' }],
    [azureVoice, { googleTtsApiKey: 'other-provider-key' }], [googleVoice, {}],
    [googleVoice, { azureSpeechKey: 'other-provider-key', azureSpeechRegion: 'southeastasia' }],
    [azureVoice, { geminiTtsApiKey: 'other-provider-key' }], [googleVoice, { geminiTtsApiKey: 'other-provider-key' }],
    [geminiVoice, {}], [geminiVoice, { googleTtsApiKey: 'other-provider-key' }],
    [geminiVoice, { azureSpeechKey: 'other-provider-key', azureSpeechRegion: 'southeastasia' }],
    [speechifyVoice, {}], [speechifyVoice, { speechifyApiKey: '   ' }], [speechifyVoice, { geminiTtsApiKey: 'other-provider-key' }],
  ] satisfies [string, SpeechConfig][])('không gọi mạng nếu dịch vụ được chọn chưa có cấu hình: %s %j', async (voice, config) => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(createVoicePcm({ ...config, fetcher }, 'Xin chào', voice)).rejects.toMatchObject({ status: 409 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each(['evil.invalid/path', 'region@evil.invalid', '../westus', 'a'.repeat(41), 'westus\n'])('không tạo URL từ region không hợp lệ: %j', async region => {
    const fetcher = vi.fn<typeof fetch>();
    const config = { azureSpeechKey: 'key', azureSpeechRegion: region, fetcher };
    expect(speechProviderStatus(config).azure).toBe(false);
    await expect(createVoicePcm(config, 'Xin chào', azureVoice)).rejects.toMatchObject({ status: 409 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each(['cosyvoice', 'vieneu', 'azure:alloy', 'google:en-US-Wavenet-A', 'gemini:Unknown', 'https://evil.invalid'])('không chấp nhận giọng ngoài danh sách: %s', async voice => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', voice)).rejects.toMatchObject({ status: 400 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([azureVoice, googleVoice, geminiVoice, speechifyVoice])('hết quota không tự retry hoặc chuyển dịch vụ: %s', async voice => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ error: { message: 'Quota exhausted' } }), { status: 429 }));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', voice)).rejects.toMatchObject({ status: 429 });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it.each(['API_KEY_INVALID', 'API_KEY_EXPIRED'])('Gemini báo khóa lỗi %s mà không lộ khóa hoặc lỗi gốc', async reason => {
    const secret = 'private-gemini-fixture';
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      error: { message: `Provider details: ${secret}`, details: [{ reason }] },
    }), { status: 400 }));
    const error = await createVoicePcm({ geminiTtsApiKey: secret, fetcher }, 'Xin chào.', geminiVoice)
      .catch((failure: unknown) => failure);
    expect(error).toMatchObject({ status: 409 });
    expect(String(error)).toContain('khóa API không hợp lệ');
    expect(String(error)).not.toContain(secret);
    expect(String(error)).not.toContain('Provider details');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it.each(['INVALID_ARGUMENT', 'FAILED_PRECONDITION'])('lỗi Google %s giữ gợi ý nhưng ẩn khóa và token dài', async status => {
    const secret = 'private-gemini-fixture';
    const otherToken = 'a'.repeat(40);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      error: { status, message: `Invalid setting ${secret} ${otherToken}` },
    }), { status: 400 }));
    const error = await createVoicePcm({ geminiTtsApiKey: secret, fetcher }, 'Xin chào.', geminiVoice)
      .catch((failure: unknown) => failure);
    expect(error).toMatchObject({ status: 502 });
    expect(String(error)).toContain('Invalid setting');
    expect(String(error)).not.toContain(secret);
    expect(String(error)).not.toContain(otherToken);
  });

  it('báo rõ Gemini không hỗ trợ vị trí máy chủ khi provider từ chối khu vực', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      error: { status: 'FAILED_PRECONDITION', message: 'User location is not supported for the API use.' },
    }), { status: 400 }));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào.', geminiVoice))
      .rejects.toMatchObject({ status: 409, message: expect.stringContaining('vị trí máy chủ') });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it.each([400, 403, 429])('Gemini HTTP %s không lộ khóa hoặc chi tiết lỗi dịch vụ', async status => {
    const secret = 'private-gemini-fixture';
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      error: { message: `Provider details: ${secret}` },
    }), { status }));
    const error = await createVoicePcm({ geminiTtsApiKey: secret, fetcher }, 'Xin chào.', geminiVoice)
      .catch((failure: unknown) => failure);
    expect(error).toMatchObject({ status: status === 429 ? 429 : 502 });
    expect(String(error)).not.toContain(secret);
    expect(String(error)).not.toContain('Provider details');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it.each([
    {},
    { candidates: [] },
    { candidates: [{ content: { parts: [] } }] },
    { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'Không có audio.' }] } }] },
    { candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ inlineData: {
      mimeType: 'audio/wav', data: Buffer.from(waveFixture()).toString('base64'),
    } }] } }] },
    { candidates: [{ finishReason: 'STOP', content: { parts: [{ inlineData: {
      mimeType: 'audio/L16;codec=pcm;rate=24000', data: Buffer.from(waveFixture()).toString('base64'),
    } }] } }] },
    { candidates: [{ finishReason: 'STOP', content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: '' } }] } }] },
    { candidates: [{ finishReason: 'STOP', content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: '%%%bad-base64' } }] } }] },
    { candidates: [{ finishReason: 'STOP', content: { parts: [
      { inlineData: { mimeType: 'audio/wav', data: Buffer.from(waveFixture()).toString('base64') } },
      { inlineData: { mimeType: 'audio/wav', data: Buffer.from(waveFixture()).toString('base64') } },
    ] } }] },
  ])('không nhận Gemini thiếu audio, sai định dạng hoặc chưa tạo xong: %j', async body => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body)));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào.', geminiVoice))
      .rejects.toMatchObject({ status: 502 });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it.each([azureVoice, googleVoice, geminiVoice, speechifyVoice])('không theo redirect hoặc gửi key sang host khác: %s', async voice => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, {
      status: 302, headers: { Location: 'https://other.invalid/collect' },
    }));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào.', voice)).rejects.toMatchObject({ status: 502 });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[1]?.redirect).toBe('manual');
    expect(fetcher.mock.calls[0]?.[0]).not.toContain('other.invalid');
  });

  it.each([new Uint8Array(), new Uint8Array([1, 2, 3])])('từ chối raw PCM rỗng hoặc thiếu nửa mẫu: %j', async bytes => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(bytes));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', azureVoice)).rejects.toMatchObject({ status: 502 });
  });

  it('chặn đoạn Google vượt 5.000 byte UTF-8 trước khi gọi mạng', async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(createVoicePcm({ ...speechConfig, fetcher }, '漢'.repeat(1667), googleVoice)).rejects.toMatchObject({ status: 400 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([{}, { audioContent: '%%%notbase64' }, { audioContent: 5 }])('từ chối Google thiếu audio hoặc base64 hỏng: %j', async body => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body)));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', googleVoice)).rejects.toMatchObject({ status: 502 });
  });

  it.each([
    ['không phải RIFF', (bytes: Uint8Array) => { bytes[0] = 0; }],
    ['không phải WAVE', (bytes: Uint8Array) => { bytes[8] = 0; }],
    ['khác PCM', (bytes: Uint8Array) => { new DataView(bytes.buffer).setUint16(20, 3, true); }],
    ['stereo', (bytes: Uint8Array) => { new DataView(bytes.buffer).setUint16(22, 2, true); }],
    ['48 kHz', (bytes: Uint8Array) => { new DataView(bytes.buffer).setUint32(24, 48000, true); }],
    ['8-bit', (bytes: Uint8Array) => { new DataView(bytes.buffer).setUint16(34, 8, true); }],
    ['thiếu fmt chunk', (bytes: Uint8Array) => { bytes.set(new TextEncoder().encode('JUNK'), 12); }],
    ['data quá dài', (bytes: Uint8Array) => { new DataView(bytes.buffer).setUint32(40, 200, true); }],
    ['data lẻ', (bytes: Uint8Array) => { new DataView(bytes.buffer).setUint32(40, 3, true); }],
    ['thiếu data chunk', (bytes: Uint8Array) => { bytes.set(new TextEncoder().encode('JUNK'), 36); }],
  ])('từ chối WAV không dùng được: %s', async (_name, mutate) => {
    const bytes = waveFixture(); mutate(bytes);
    for (const voice of [googleVoice, geminiVoice]) {
      const fetcher = vi.fn<typeof fetch>().mockResolvedValue(voice === googleVoice ? googleAudio(bytes) : geminiAudio(bytes));
      await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', voice)).rejects.toMatchObject({ status: 502 });
    }
  });

  it('từ chối WAV bị cắt ngang giữa header hoặc data', async () => {
    for (const size of [10, 42, 47]) {
      for (const voice of [googleVoice, geminiVoice]) {
        const bytes = waveFixture().slice(0, size);
        const fetcher = vi.fn<typeof fetch>().mockResolvedValue(voice === googleVoice ? googleAudio(bytes) : geminiAudio(bytes));
        await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', voice)).rejects.toMatchObject({ status: 502 });
      }
    }
  });
});
