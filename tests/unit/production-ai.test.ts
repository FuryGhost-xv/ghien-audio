import { describe, expect, it, vi } from 'vitest';
import { createVoicePcm, speechProviderStatus, type SpeechConfig } from '../../features/production/server/speech';
import { translateToVietnamese, translationProviderStatus } from '../../features/production/server/translation';

const azureVoice = 'azure:vi-VN-HoaiMyNeural';
const googleVoice = 'google:vi-VN-Wavenet-A';
const speechConfig = { azureSpeechKey: 'azure-test', azureSpeechRegion: 'southeastasia', googleTtsApiKey: 'google-test' };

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

describe('Azure Speech và Google Cloud TTS adapter', () => {
  it('Azure gửi SSML đã escape và nhận raw PCM 24 kHz', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(new Uint8Array([1, 2, 3, 4])));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, `<voice name="evil">A & B's</voice>`, azureVoice)).resolves.toEqual(new Uint8Array([1, 2, 3, 4]));
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[0]).toBe('https://southeastasia.tts.speech.microsoft.com/cognitiveservices/v1');
    const init = fetcher.mock.calls[0]?.[1];
    expect(init).toMatchObject({ method: 'POST', redirect: 'error' });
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
    expect(init).toMatchObject({ method: 'POST', redirect: 'error' });
    expect(new Headers(init?.headers).get('x-goog-api-key')).toBe('google-test');
    expect(JSON.parse(String(init?.body))).toEqual({
      input: { text: 'Xin chào.' }, voice: { languageCode: 'vi-VN', name: 'vi-VN-Wavenet-A' },
      audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 24000 },
    });
  });

  it('trạng thái cấu hình độc lập giữa hai dịch vụ, Azure cần region hợp lệ', () => {
    expect(speechProviderStatus({})).toEqual({ azure: false, google: false });
    expect(speechProviderStatus({ azureSpeechKey: 'key' })).toEqual({ azure: false, google: false });
    expect(speechProviderStatus({ azureSpeechKey: 'key', azureSpeechRegion: 'southeastasia' })).toEqual({ azure: true, google: false });
    expect(speechProviderStatus({ googleTtsApiKey: 'key' })).toEqual({ azure: false, google: true });
    expect(speechProviderStatus(speechConfig)).toEqual({ azure: true, google: true });
  });

  it.each([
    [azureVoice, {}], [azureVoice, { azureSpeechKey: 'key' }], [azureVoice, { azureSpeechRegion: 'southeastasia' }],
    [azureVoice, { googleTtsApiKey: 'other-provider-key' }], [googleVoice, {}],
    [googleVoice, { azureSpeechKey: 'other-provider-key', azureSpeechRegion: 'southeastasia' }],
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

  it.each(['cosyvoice', 'vieneu', 'azure:alloy', 'google:en-US-Wavenet-A', 'https://evil.invalid'])('không chấp nhận giọng ngoài danh sách: %s', async voice => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', voice)).rejects.toMatchObject({ status: 400 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([azureVoice, googleVoice])('hết quota không tự retry hoặc chuyển dịch vụ: %s', async voice => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ error: { message: 'Quota exhausted' } }), { status: 429 }));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', voice)).rejects.toMatchObject({ status: 429 });
    expect(fetcher).toHaveBeenCalledTimes(1);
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
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(googleAudio(bytes));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', googleVoice)).rejects.toMatchObject({ status: 502 });
  });

  it('từ chối WAV bị cắt ngang giữa header hoặc data', async () => {
    for (const size of [10, 42, 47]) {
      const fetcher = vi.fn<typeof fetch>().mockResolvedValue(googleAudio(waveFixture().slice(0, size)));
      await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', googleVoice)).rejects.toMatchObject({ status: 502 });
    }
  });
});
