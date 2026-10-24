import { describe, expect, it, vi } from 'vitest';
import { createVoicePcm } from '../../features/production/server/alibaba';
import {
  translateToVietnamese,
  translationProviderStatus,
} from '../../features/production/server/translation';

const voiceConfig = {
  apiKey: 'test-key',
  baseUrl: 'https://workspace.cn-beijing.maas.aliyuncs.com',
  ttsVoice: 'voice-vi',
};

describe('Groq, Gemini và CosyVoice adapter', () => {
  it('gửi yêu cầu tới Qwen 3.8 qua Groq', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: 'Bản dịch.' } }],
    })));

    await expect(translateToVietnamese({ groqApiKey: 'groq-key', fetcher }, 'groq', '原文', 'Tiếng Trung'))
      .resolves.toBe('Bản dịch.');
    expect(String(fetcher.mock.calls[0]?.[0])).toBe('https://api.groq.com/openai/v1/chat/completions');
    const request = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
    expect(request.model).toBe('qwen/qwen3.8-27b');
  });

  it('gửi cùng định dạng yêu cầu tới Gemini', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: 'Bản dịch Gemini.' } }],
    })));

    await expect(translateToVietnamese({ geminiApiKey: 'gemini-key', fetcher }, 'gemini', '原文', 'Tiếng Trung'))
      .resolves.toBe('Bản dịch Gemini.');
    expect(String(fetcher.mock.calls[0]?.[0])).toBe(
      'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    );
    expect(fetcher.mock.calls[0]?.[1]?.headers).toMatchObject({
      Authorization: 'Bearer gemini-key',
      'x-goog-api-client': 'ghien-audio/1.0',
    });
  });

  it('chỉ báo sẵn sàng cho nhà cung cấp có khóa', () => {
    expect(translationProviderStatus({ groqApiKey: 'key' })).toEqual({ groq: true, gemini: false });
    expect(translationProviderStatus({ geminiApiKey: 'key' })).toEqual({ groq: false, gemini: true });
  });

  it('không gọi mạng khi nhà cung cấp được chọn chưa có khóa', async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(translateToVietnamese({ fetcher }, 'gemini', 'Source', 'Tiếng Anh'))
      .rejects.toThrow('Chưa cấu hình Gemini');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('tải PCM từ URL kết quả CosyVoice đã được kiểm tra', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        output: { audio: { url: 'https://result.aliyuncs.com/chapter.pcm' } },
      })))
      .mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3, 4])));

    await expect(createVoicePcm({ ...voiceConfig, fetcher }, 'Xin chào', 'cosyvoice', 'Đọc rõ.'))
      .resolves.toEqual(new Uint8Array([1, 2, 3, 4]));
    const request = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
    expect(request.input).toMatchObject({
      voice: 'voice-vi', format: 'pcm', sample_rate: 24000, language_hints: ['vi'],
    });
  });

  it('không tải audio từ tên miền ngoài Alibaba', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      output: { audio: { url: 'https://example.com/chapter.pcm' } },
    })));

    await expect(createVoicePcm({ ...voiceConfig, fetcher }, 'Xin chào', 'cosyvoice', ''))
      .rejects.toThrow('địa chỉ audio không hợp lệ');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('không gửi khóa CosyVoice đến endpoint không thuộc Alibaba', async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(createVoicePcm({
      ...voiceConfig,
      baseUrl: 'https://example.com',
      fetcher,
    }, 'Xin chào', 'cosyvoice', '')).rejects.toThrow('Địa chỉ Alibaba');
    expect(fetcher).not.toHaveBeenCalled();
  });
});
