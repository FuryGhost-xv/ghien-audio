# Báo cáo chọn Groq/Qwen hoặc Gemini khi dịch

## 1. Yêu cầu và kết quả

Trang quản trị cần cho phép chọn một trong hai dịch vụ trước khi dịch chương:

- Qwen 3.8 chạy qua Groq.
- Gemini 3.8 Flash.

Kết quả triển khai:

- Quản trị viên chọn nhà cung cấp trong mục **Dịch & lồng giọng**.
- Lựa chọn được gửi cùng từng lượt dịch và được kiểm tra ở máy chủ.
- Chỉ nhà cung cấp có API key phía máy chủ mới được chọn.
- CosyVoice tiếp tục xử lý phần tạo giọng, tách khỏi phần dịch.
- Không thêm bảng, cột hoặc migration database.

## 2. File thay đổi và mục đích

- `features/production/server/translation.ts`: adapter dịch dùng chung cho Groq và Gemini.
- `features/production/server/alibaba.ts`: chỉ còn trách nhiệm gọi CosyVoice.
- `features/production/server/routes.ts`: đọc trạng thái cấu hình của từng nhà cung cấp và truyền cấu hình server.
- `features/production/server/studio.ts`: xác thực `provider` và dùng nhà cung cấp được chọn cho mỗi đoạn.
- `features/production/components/studio.tsx`: thêm ô chọn nhà cung cấp và trạng thái chưa cấu hình.
- `features/production/types.ts`: khai báo hai giá trị nhà cung cấp hợp lệ.
- `app/globals.css`: bố cục chọn nhà cung cấp trên desktop và mobile.
- `.env.example`, `cloudflare-env.d.ts`: mô tả biến môi trường mới.
- `tests/unit/production-ai.test.ts`: kiểm tra endpoint, model, phản hồi và khóa còn thiếu.
- `tests/integration/production.test.ts`: kiểm tra lựa chọn đi qua toàn bộ luồng sản xuất.
- `tests/e2e/full-coverage.spec.ts`: cập nhật nội dung trạng thái cấu hình trên giao diện.

## 3. Code chính

### Trước

Phần dịch chỉ nhận một cấu hình Alibaba và luôn gọi Qwen:

```ts
const translated = await translateToVietnamese(
  config,
  chunk.source_text,
  project.sourceLanguage,
);
```

### Sau

Máy chủ chỉ chấp nhận hai giá trị cố định rồi truyền lựa chọn vào adapter:

```ts
const input = z.object({
  action: z.literal('translate_next'),
  projectId: idSchema,
  provider: z.enum(['groq', 'gemini']),
}).strict().parse(raw);

return translateNext(db, project, projectId, input.provider, config);
```

Adapter dùng chung định dạng Chat Completions. URL không lấy từ người dùng nên API key không thể bị gửi sang tên miền tùy ý:

```ts
const providers = {
  groq: {
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'qwen/qwen3.8-27b',
  },
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-3.8-flash',
  },
} as const;
```

Giao diện gửi lựa chọn cùng mỗi lượt dịch:

```tsx
const result = await api('/api/admin/production', {
  action,
  projectId,
  ...(action === 'translate_next' ? { provider } : {}),
});
```

## 4. Luồng thực thi

1. Quản trị viên mở một bản sản xuất.
2. Giao diện nhận trạng thái `groq` và `gemini` từ API quản trị.
3. Quản trị viên chọn **Qwen 3.8 qua Groq** hoặc **Gemini 3.8 Flash**.
4. Nút dịch gửi `provider` cùng `projectId`.
5. Máy chủ kiểm tra provider bằng Zod.
6. Adapter lấy đúng API key và model từ biến môi trường phía máy chủ.
7. Nội dung nguồn được gửi đến endpoint cố định của nhà cung cấp.
8. Bản dịch được lưu vào `production_chunks` theo luồng hiện có.
9. Khi dịch xong, quản trị viên vẫn biên tập rồi tạo audio bằng CosyVoice như trước.

## 5. Lý do chọn cách này

Groq và Gemini đều hỗ trợ định dạng OpenAI Chat Completions. Một adapter dùng chung tránh hai luồng dịch trùng lặp và không cần thêm SDK hoặc dependency. Lựa chọn chỉ có ý nghĩa trong lúc dịch, nên không cần thêm cột database. Trong một lần bấm, giao diện giữ nguyên provider cho toàn bộ các đoạn.

## 6. Database, môi trường và bảo mật

- Database: không thay đổi.
- Migration: không có.
- Dependency: không thêm.
- Biến môi trường mới:
  - `GROQ_API_KEY` — secret do chủ Site nhập trực tiếp.
  - `GEMINI_API_KEY` — secret do chủ Site nhập trực tiếp.
  - `GROQ_TRANSLATION_MODEL=qwen/qwen3.8-27b`.
  - `GEMINI_TRANSLATION_MODEL=gemini-3.8-flash`.
- Biến `QWEN_TRANSLATION_MODEL` cũ đã được bỏ khỏi cấu hình chạy vì phần dịch không còn gọi Alibaba.
- `DASHSCOPE_API_KEY`, `DASHSCOPE_BASE_URL` và `DASHSCOPE_TTS_VOICE` chỉ còn dùng cho CosyVoice.
- Hai endpoint dịch được định nghĩa cố định phía máy chủ; client không thể gửi URL tùy ý.

Hai API key từng được gửi trong chat không được dùng hoặc ghi vào source. Chủ Site cần thu hồi chúng và nhập key mới trực tiếp trong Site settings với tùy chọn **Secret**.

## 7. Review code

Phát hiện và sửa trong lúc review:

- Loại bỏ logic dịch khỏi `alibaba.ts` để file này không còn hai trách nhiệm.
- Loại bỏ kiểu `TranslationProvider` trùng lặp và dùng kiểu chung trong `features/production/types.ts`.
- Không lưu provider vào database vì giao diện đã gửi provider cho toàn bộ vòng lặp dịch trong một lần thao tác.
- Không cho client cung cấp base URL, tránh làm lộ API key qua endpoint giả.
- Ô chọn và nút dịch xếp một hàng trên desktop, một cột trên mobile.

Sau review không còn phát hiện cần sửa trong phạm vi yêu cầu.

## 8. Kiểm thử

- `npm run typecheck`: đạt.
- `npm run lint`: đạt, 0 cảnh báo.
- `npm test -- tests/unit/production-ai.test.ts tests/integration/production.test.ts`: đạt, 2 file và 9 test.
- `npm test`: đạt, 20 file và 167 test.
- `npm run test:e2e -- tests/e2e/full-coverage.spec.ts --project=desktop`: đạt, 5/5 test.
- `npm run test:e2e -- tests/e2e/full-coverage.spec.ts --project=mobile`: đạt, 5/5 test.
- `npm run build`: đạt.
- `npm run security:secrets`: chưa chạy được vì máy không có Gitleaks 8.30.1. Kiểm tra thủ công các mẫu Groq/Gemini trong file được theo dõi không phát hiện key.

## 9. Triển khai và Git

- Ngày 24/10/2026, chủ Site đã cấu hình đúng hai Secret `GROQ_API_KEY` và `GEMINI_API_KEY`; công cụ quản lý Sites chỉ xác nhận tên, trạng thái Secret và revision, không đọc lại giá trị.
- Sites environment revision: `28`.
- Internal Sites source: giữ nguyên phiên bản đã kiểm thử; lần này không sửa mã nguồn. Báo cáo local được cập nhật sau khi triển khai cấu hình.
- Sites version: `8`.
- Sites deployment: `appgdep_6adca249bc90819199167d704357c74e`, trạng thái `succeeded`, đã áp dụng environment revision `28` tại `https://ghien-audio-moi.fuzzygrape17.chatgpt.site` ngày 24/10/2026.
- GitHub mirror: không cập nhật; yêu cầu hiện tại không cho phép push GitHub ngoài lịch đã định.

## 10. Giới hạn còn lại

- Hai Secret đã được cấu hình và triển khai, nhưng lượt gọi dịch thật chưa được thực hiện trong tác vụ này vì cần một bản sản xuất có nội dung nguồn trong trang quản trị.
- Hai giá trị từng xuất hiện trong chat vẫn nên được thu hồi sau khi thử nghiệm và thay bằng key mới trong Site settings.
- Groq Qwen 3.8 hiện là model preview, nên nhà cung cấp có thể đổi hạn mức hoặc thay model sau này.
- Nếu một lượt dịch bị ngắt và tải lại trang, quản trị viên cần chọn lại nhà cung cấp trước khi tiếp tục.
