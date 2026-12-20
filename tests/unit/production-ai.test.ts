import { describe, expect, it, vi } from 'vitest';
import { createVoicePcm } from '../../features/production/server/speech';
import { translateToVietnamese, translationProviderStatus } from '../../features/production/server/translation';

const speechifyVoice = 'speechify:thanh-diep';
const speechConfig = { speechifyApiKey: 'speechify-test' };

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

  it.each([402, 401, 403, 429, 500])('lỗi HTTP %s không lộ key hoặc tự gọi lại', async status => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('speechify-test private upstream', { status }));
    const error = await createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', speechifyVoice).catch(error => error);
    expect(error.status).toBe([402, 429].includes(status) ? status : 502);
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

  it('không theo redirect từ SpeechifyAI', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, {
      status: 302, headers: { Location: 'https://other.invalid/collect' },
    }));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào.', speechifyVoice))
      .rejects.toMatchObject({ status: 502 });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[1]?.redirect).toBe('manual');
  });

  it.each([10, 42, 47])('từ chối WAV bị cắt còn %s byte', async size => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(speechifyAudio(waveFixture().slice(0, size)));
    await expect(createVoicePcm({ ...speechConfig, fetcher }, 'Xin chào', speechifyVoice))
      .rejects.toMatchObject({ status: 502 });
  });
});
