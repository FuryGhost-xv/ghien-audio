import { describe, expect, it, vi } from 'vitest';
import { createVoicePcm, translateToVietnamese } from '../../features/production/server/alibaba';

const base = {
  apiKey: 'test-key',
  baseUrl: 'https://workspace.cn-beijing.maas.aliyuncs.com',
  ttsVoice: 'voice-vi',
};

describe('Qwen và CosyVoice adapter', () => {
  it('gửi yêu cầu dịch tới Qwen và đọc nội dung trả về', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: 'Bản dịch.' } }],
    })));

    await expect(translateToVietnamese({ ...base, fetcher }, '原文', 'Tiếng Trung'))
      .resolves.toBe('Bản dịch.');
    expect(String(fetcher.mock.calls[0]?.[0])).toBe(
      base.baseUrl + '/compatible-mode/v1/chat/completions',
    );
  });

  it('tải PCM từ URL kết quả CosyVoice đã được kiểm tra', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        output: { audio: { url: 'https://result.aliyuncs.com/chapter.pcm' } },
      })))
      .mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3, 4])));

    await expect(createVoicePcm({ ...base, fetcher }, 'Xin chào', 'cosyvoice', 'Đọc rõ.'))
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

    await expect(createVoicePcm({ ...base, fetcher }, 'Xin chào', 'cosyvoice', ''))
      .rejects.toThrow('địa chỉ audio không hợp lệ');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('không gửi khóa đến endpoint không thuộc Alibaba', async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(translateToVietnamese({
      ...base,
      baseUrl: 'https://example.com',
      fetcher,
    }, 'Source', 'Tiếng Anh')).rejects.toThrow('Địa chỉ Alibaba');
    expect(fetcher).not.toHaveBeenCalled();
  });
});
