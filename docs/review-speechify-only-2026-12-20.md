# Chỉ dùng SpeechifyAI để tạo giọng

Ngày 20/12/2026. Bản sửa xuất phát từ Site v63, commit `a6d9a5a`. Xưởng **Dịch & lồng giọng** dùng SpeechifyAI để tạo audio mới. Gemini và Qwen qua Groq vẫn xuất hiện trong phần dịch.

## Giao diện và bản nháp

`features/production/types.ts` khai báo một danh sách bốn giọng. `features/production/components/studio.tsx` bỏ ô chọn dịch vụ, hiển thị tên SpeechifyAI và cho chọn Thanh Diệp, Khánh, Dung hoặc An Nhiên.

Trước đây trình phát chọn giọng từ danh sách dựa theo nhà cung cấp và cấu hình. Giờ giọng đã lưu được dùng nếu vẫn nằm trong danh sách. Giọng mặc định là Thanh Diệp.

```tsx
const selectedVoice = productionVoices.find(voice => voice.id === draft?.voice) ?? defaultProductionVoice;
```

Bản nháp có audio từ giọng cũ vẫn phát và tải phần đã tạo qua cùng bộ xuất MP3. Khi bấm **Tạo audio**, phần mới bắt đầu bằng giọng SpeechifyAI đã chọn. Chỉ nối đoạn đã có khi cả văn bản lẫn mã giọng khớp.

```tsx
const voice = selectedVoice.id;
const resume = oldSpeech?.text === draft.text && oldSpeech.voice === voice && oldSpeech.parts.length < parts.length;
next.voice = voice;
next.speech = resume ? oldSpeech : { text: draft.text, voice, parts: [] };
```

## API và cấu hình

`features/production/server/routes.ts` dùng cùng danh sách giọng để kiểm tra yêu cầu tạo audio và nghe mẫu SpeechifyAI. Yêu cầu giọng đã bỏ hoặc thao tác `preview_gemini` trả HTTP 400 trước khi gọi dịch vụ. Quyền quản trị, kiểm tra cùng nguồn và API tải audio lưu từ luồng cũ tiếp tục dùng luồng hiện có.

```ts
const speechConfig = { speechifyApiKey: env.SPEECHIFY_API_KEY?.trim() };
const voiceProviders = { speechify: Boolean(speechConfig.speechifyApiKey) };
```

`features/production/server/speech.ts` bỏ các nhánh Azure Speech, Google WaveNet và Gemini TTS. Server chỉ gửi yêu cầu tạo giọng tới endpoint SpeechifyAI cố định. Server giữ giới hạn ký tự, thời gian chờ, từ chối chuyển hướng và kiểm tra WAV mono PCM 16-bit 24 kHz. Trình duyệt lưu các đoạn PCM vào IndexedDB và mã hóa MP3 bằng luồng hiện có.

```ts
response = await (config.fetcher || fetch)('https://api.speechify.ai/v1/audio/speech', {
  method: 'POST',
  // Cấu hình gồm key, giọng và định dạng WAV.
  redirect: 'manual',
  signal: AbortSignal.timeout(120_000),
});
```

`.env.example` và `cloudflare-env.d.ts` bỏ khai báo Azure và Google TTS. Site vẫn đọc `GEMINI_API_KEY` để dịch. Tác vụ không đổi secret ở môi trường live, D1, R2, schema, migration hoặc dependency.

## Rà soát và kiểm thử

Rà lại từ ô giọng đến API, lưu tiến độ và tải MP3. Đã bỏ trạng thái cấu hình lặp trong giao diện. Bài kiểm thử đăng MP3 dùng thao tác **Thêm giọng đọc** của form chương hiện tại để tải tệp. Bài hồi quy dùng bản nháp có mã Gemini cũ và kiểm tra còn tải được MP3 trước khi tạo lại bằng SpeechifyAI.

- `npm run typecheck`, `npm run lint`, `git diff --check` và build Sites đạt.
- `npm test` đạt 355 ca trong 31 tệp. Bài test giữ luồng dịch, từ chối nhà cung cấp TTS đã bỏ, thử bốn giọng SpeechifyAI và kiểm tra dữ liệu cũ ở chế độ đọc.
- `node scripts/test-speech-workerd.mjs` đạt với outbound giả lập. Bài kiểm tra WAV, giọng cũ và từ chối chuyển hướng.
- Playwright xưởng audio đạt 20/20 ca trên Chrome desktop và mobile. Luồng đã kiểm tra tiếp tục audio, dịch, tải MP3, đăng chương bằng MP3 và tải lại bản nháp có giọng cũ.
- `npm run security:secrets` dùng Gitleaks 8.30.1, không tìm thấy khóa trong mã và lịch sử đã quét.

Các ca tự động dùng dữ liệu giả lập. Chưa xác nhận tạo audio bằng quota SpeechifyAI thật trong lượt này.

## Phát hành

Bản sửa được chuẩn bị từ kho nguồn nội bộ Sites. Kho GitHub là luồng đồng bộ riêng.
