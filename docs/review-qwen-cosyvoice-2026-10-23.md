# Báo cáo code: chuyển sang Qwen và CosyVoice

Ngày: 23/10/2026  
Phạm vi: Site `ghien-audio-fresh-20261022`  
Kết quả review: không còn lệnh gọi API OpenAI trong tính năng dịch và tạo giọng.

## Lý do thay đổi

Chủ sở hữu không muốn sử dụng dịch vụ OpenAI. Phương án local cũ có `qwen2.5:7b` và một TTS HTTP adapter, nhưng chưa gắn runtime tiếng Việt thật và chỉ hoạt động khi máy local chạy. Website công khai cần nhà cung cấp online.

Giải pháp mới dùng:

- Qwen trên Alibaba Model Studio để dịch sang tiếng Việt.
- CosyVoice 3.5 để tạo giọng tiếng Việt từ một voice ID đã clone.
- D1/R2 và toàn bộ quy trình sửa bản dịch, nghe thử, phát hành được giữ nguyên.

Qwen3-TTS mã nguồn mở hiện không công bố hỗ trợ tiếng Việt, nên không được dùng cho audio của website. CosyVoice 3.5 công bố hỗ trợ tiếng Việt với giọng clone.

## Vị trí và công dụng

| Vị trí | Công dụng |
|---|---|
| `features/production/server/alibaba.ts` | Gọi Qwen và CosyVoice, đọc kết quả và kiểm tra URL audio. |
| `features/production/server/routes.ts` | Đọc cấu hình DashScope từ môi trường server và không đưa khóa xuống trình duyệt. |
| `features/production/server/studio.ts` | Dùng adapter mới, ghi metadata `qwen-cosyvoice` và giới hạn chỉ dẫn giọng ở 100 ký tự. |
| `features/production/components/studio.tsx` | Đổi thông báo cấu hình, tách trạng thái sẵn sàng của Qwen và CosyVoice. |
| `features/production/types.ts` | Thay danh sách giọng OpenAI bằng một giọng CosyVoice do server cấu hình. |
| `drizzle/0015_switch_qwen_cosyvoice.sql` | Đổi dữ liệu giọng cũ sang `cosyvoice`; không thêm bảng mới. |
| `.env.example`, `cloudflare-env.d.ts` | Khai báo khóa, endpoint, model Qwen, model CosyVoice và voice ID. |
| `tests/unit/production-ai.test.ts` | Kiểm tra request Qwen, request CosyVoice và chặn endpoint ngoài Alibaba. |

## Code đã thay

### 1. Trước: gọi OpenAI cố định

```ts
fetch('https://api.openai.com/v1/' + path, {
  headers: { Authorization: 'Bearer ' + config.apiKey },
});
```

### 2. Sau: endpoint Alibaba lấy từ môi trường server

`features/production/server/alibaba.ts`

```ts
const url = new URL(config.baseUrl);
if (url.protocol !== 'https:' || !url.hostname.endsWith('.aliyuncs.com')) {
  throw new HttpError('Địa chỉ Alibaba Model Studio không hợp lệ.', 409);
}

const response = await fetch(
  configuredBaseUrl(config) + '/compatible-mode/v1/chat/completions',
  {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + config.apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  },
);
```

Công dụng: chỉ cho phép gửi khóa tới HTTPS endpoint thuộc `aliyuncs.com`, tránh cấu hình nhầm làm lộ khóa.

### 3. Dịch bằng Qwen

```ts
{
  model: config.translationModel || 'qwen-plus',
  messages: [
    { role: 'system', content: translationInstruction },
    { role: 'user', content: sourceText },
  ],
  temperature: 0.2,
}
```

Công dụng: giữ kết quả dịch ổn định hơn và chỉ yêu cầu bản dịch, không yêu cầu phần giải thích.

### 4. Tạo giọng tiếng Việt bằng CosyVoice

```ts
{
  model: config.ttsModel || 'cosyvoice-v3.5-flash',
  input: {
    text,
    voice: config.ttsVoice,
    format: 'pcm',
    sample_rate: 24_000,
    language_hints: ['vi'],
    instruction,
  },
}
```

Công dụng: nhận PCM 24 kHz để quy trình hiện tại ghép WAV và lưu R2 mà không cần đổi database hoặc trình phát.

### 5. Tách cấu hình dịch và giọng

`features/production/server/routes.ts`

```ts
const configured = Boolean(env.DASHSCOPE_API_KEY && env.DASHSCOPE_BASE_URL);
const voiceConfigured = configured && Boolean(env.DASHSCOPE_TTS_VOICE);
```

Công dụng: quản trị viên có thể dùng Qwen để dịch trước; nút tạo audio chỉ mở khi đã có voice ID tiếng Việt.

## Cấu hình cần có

```env
DASHSCOPE_API_KEY=
DASHSCOPE_BASE_URL=https://WORKSPACE_ID.cn-beijing.maas.aliyuncs.com
QWEN_TRANSLATION_MODEL=qwen-plus
COSYVOICE_TTS_MODEL=cosyvoice-v3.5-flash
DASHSCOPE_TTS_VOICE=
```

`DASHSCOPE_API_KEY` phải là secret phía server. `DASHSCOPE_TTS_VOICE` là ID của giọng CosyVoice đã clone và hỗ trợ tiếng Việt.

## Review và kiểm tra

Các phát hiện đã sửa:

1. Database đã triển khai vẫn có default giọng `marin`; code tạo dự án nay ghi rõ `cosyvoice`, migration đổi các bản nháp cũ.
2. Bỏ bộ chọn gồm tám giọng OpenAI; giao diện chỉ hiển thị giọng CosyVoice đã cấu hình.
3. Tách cấu hình dịch và cấu hình giọng để thiếu voice ID không khóa nút dịch.
4. Chặn base URL và URL tải audio ngoài tên miền Alibaba trước khi gửi khóa hoặc tải dữ liệu.
5. Hạ giới hạn chỉ dẫn giọng từ 500 xuống 100 ký tự theo giới hạn CosyVoice 3.5.

Kết quả kiểm tra:

- `npm run typecheck`: đạt.
- `npm run lint`: đạt.
- `npm test`: 20 tệp, 163 bài test đạt.
- `npm run test:coverage`: đạt; line coverage 93,9%.
- `npm run build`: đạt.

## Giới hạn còn lại

- Chưa thể gọi API thật vì Site chưa có DashScope API key, workspace endpoint và voice ID.
- Test dùng response giả lập theo contract chính thức; chất lượng dịch và phát âm tiếng Việt phải được nghe thử sau khi cấu hình tài khoản thật.
- CosyVoice tiếng Việt cần giọng clone. Chỉ sử dụng bản ghi giọng mà chủ sở hữu có quyền sử dụng.
