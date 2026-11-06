# Báo cáo code: Azure Speech và Google Cloud TTS

Ngày: 03/11/2026. Site: `appgprj_6ad9b1fa20a8819194dda408d0643cf7`.

## 1. Yêu cầu và kết quả

Thay phần tạo giọng CosyVoice bằng hai dịch vụ online để quản trị viên chọn: Azure Speech và Google Cloud Text-to-Speech. Website không cần máy cá nhân chạy mô hình TTS. Giữ phần dịch Groq/Gemini, nghe thử, lưu audio và phát hành chương hiện có.

Giao diện có chọn dịch vụ, chọn giọng tiếng Việt, trạng thái cấu hình, hướng dẫn cấu hình, tiến độ từng đoạn, tiếp tục khi lỗi, nghe thử và phát hành. Hai giọng Azure: Hoài Mỹ/Nam Minh; bốn giọng Google: WaveNet A/B/C/D.

**Chưa có khóa TTS trên Site tại thời điểm thực hiện.** Kiểm thử dùng phản hồi giả lập đúng hợp đồng API; chưa xác minh kết nối tài khoản, hạn mức hay chất lượng giọng thật.

## 2. Các tệp thay đổi

| Tệp | Công dụng |
|---|---|
| `features/production/server/speech.ts` | Gọi hai dịch vụ, kiểm tra cấu hình, SSML, PCM/WAV và lỗi |
| `features/production/server/alibaba.ts` | Xóa adapter CosyVoice cũ |
| `features/production/types.ts` | Danh sách giọng hợp lệ và trạng thái cấu hình từng dịch vụ |
| `features/production/server/routes.ts` | Đọc secret ở server, trả trạng thái cấu hình; giữ quyền admin/Origin |
| `features/production/server/studio.ts` | Lưu dịch vụ/giọng vào cột voice hiện có, chia đoạn ngắn, tạo/ghép/phát hành |
| `features/production/components/studio.tsx` | Giao diện chọn giọng, lưu, tạo, tiếp tục, nghe thử, phát hành |
| `app/globals.css` | Bố cục lựa chọn và trạng thái dịch vụ trên desktop/mobile |
| `cloudflare-env.d.ts`, `.env.example` | Khai báo ba cấu hình TTS mới, bỏ cấu hình CosyVoice trong source |
| `tests/unit/production-ai.test.ts` | Hợp đồng API, cấu hình, escape, PCM/WAV, hạn mức |
| `tests/integration/production.test.ts` | Hai luồng tạo WAV/phát hành, tiếp tục, giữ giọng, audio cũ |
| `tests/api/production.test.ts` | Quyền, CSRF, không lộ key, kiểm tra server khi bỏ qua UI |
| `tests/e2e/full-coverage.spec.ts` | Kiểm thử giao diện hai dịch vụ và các trạng thái lỗi/thiếu cấu hình |
| `docs/ARCHITECTURE.md` | Cập nhật vị trí adapter đang dùng |

Tệp báo cáo sửa lỗi bản dịch ngày 24/10 đã có thay đổi local từ lượt trước, chỉ bổ sung kết quả deployment phiên bản 9. Giữ nguyên thay đổi đó. Các báo cáo CosyVoice cũ là lịch sử, không phải hướng dẫn cấu hình hiện tại.

## 3. Code trước và sau

### 3.1. Kết nối TTS

Trước, `server/alibaba.ts` gọi CosyVoice, nhận URL rồi tải audio lần nữa:

```ts
const response = await postJson(config, '/api/v1/services/audio/tts/SpeechSynthesizer', {
  model: config.ttsModel || 'cosyvoice-v3.5-flash',
  input: { text: input, voice: config.ttsVoice, format: 'pcm', sample_rate: 24_000,
    language_hints: ['vi'], ...(instructions ? { instruction: instructions } : {}) },
});
const data = await response.json() as { output?: { audio?: { url?: string } } };
const audioResponse = await (config.fetcher || fetch)(checkedAudioUrl(data.output?.audio?.url));
```

Sau, `server/speech.ts` gửi Azure SSML đã escape và yêu cầu PCM chuẩn:

```ts
headers: {
  'Ocp-Apim-Subscription-Key': config.azureSpeechKey!,
  'Content-Type': 'application/ssml+xml',
  'X-Microsoft-OutputFormat': 'raw-24khz-16bit-mono-pcm',
  'User-Agent': 'ghien-audio',
},
body: `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="vi-VN"><voice name="${voice.name}">${escapeXml(input)}</voice></speak>`,
```

Giọng chỉ lấy từ danh sách cố định. Escape ký tự XML ngăn nội dung truyện trở thành thẻ SSML. Region chỉ chấp nhận chữ thường, số và dấu gạch; domain đích luôn thuộc Microsoft. Khóa không nằm trong URL.

Google dùng endpoint cố định và khóa Cloud TTS riêng:

```ts
headers: { 'x-goog-api-key': config.googleTtsApiKey!, 'Content-Type': 'application/json' },
body: JSON.stringify({
  input: { text: input },
  voice: { languageCode: 'vi-VN', name: voice.name },
  audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 24_000 },
}),
```

Không tự lấy `GEMINI_API_KEY` để gọi Cloud TTS. Hai dịch vụ có quyền và cấu hình khác nhau.

### 3.2. Ghép audio đúng định dạng

Google trả `audioContent` base64 có container WAV. Không thể ghép nguyên các WAV với nhau hoặc luôn bỏ 44 byte. Hàm `wavePcm` đọc từng chunk RIFF:

```ts
const kind = text(offset, offset + 4);
const length = view.getUint32(offset + 4, true);
const start = offset + 8;
if (start + length > end) throw invalid();
// fmt phải là PCM, mono, 16 bit, 24 kHz.
if (kind === 'data') {
  if (pcm) throw invalid();
  pcm = wave.subarray(start, start + length);
}
offset = start + length + (length % 2);
```

Kiểm tra thêm kích thước RIFF, chunk bị cắt, byte rate, block alignment, phần format và dữ liệu rỗng/lẻ byte. Sau kiểm tra, cả hai dịch vụ đều trả raw PCM mono 16 bit 24 kHz về pipeline. Pipeline ghi một WAV header duy nhất rồi ghép các phần theo thứ tự.

### 3.3. Giới hạn Google và dữ liệu đang dùng

Trước, mỗi phần tạo giọng tối đa 3.800 ký tự. Sau, `server/studio.ts`:

```ts
const parts = splitProductionText(input.translatedText, 1_000);
```

1.000 UTF-16 code units chiếm tối đa 3.000 byte UTF-8, dưới giới hạn 5.000 byte/input của Google. Vẫn dùng bộ chia theo đoạn/câu/từ hiện có. Adapter cũng kiểm tra byte trước khi gửi Google, đề phòng dữ liệu cũ hoặc lời gọi khác.

Không thêm bảng. Cột `production_projects.voice` lưu cả dịch vụ và giọng, ví dụ `azure:vi-VN-HoaiMyNeural` hoặc `google:vi-VN-Wavenet-A`. Khi tiếp tục, server dùng giọng đã lưu:

```ts
const pcm = await createVoicePcm(config, part.text, project.voice);
```

Chọn giọng khác chỉ có hiệu lực sau khi bấm lưu/chuẩn bị lại; các phần cũ được xóa và tạo lại để tránh trộn giọng. Audio CosyVoice đã hoàn tất vẫn nghe/phát hành được. Công việc giọng cũ đang dở phải chuẩn bị lại; không sửa hàng loạt dữ liệu cũ.

### 3.4. Giao diện và review

`components/studio.tsx` dùng một state giọng; dịch vụ được suy ra từ danh sách giọng, không thêm state dịch vụ trùng lặp. Trạng thái “Đã có cấu hình” chỉ cho biết server có key/region, không khẳng định tài khoản đã xác thực.

Có thể lưu bản dịch khi chưa có key. Chỉ nút tạo audio phụ thuộc cấu hình giọng đã lưu. Khi lỗi quota, phần chưa xong giữ trạng thái chờ; các phần DONE không gọi lại API. Không tự đổi sang dịch vụ khác.

Review độc lập phát hiện nút phát hành vẫn có thể dùng WAV cũ sau khi sửa nội dung/giọng. Đã khóa nút và kiểm tra lại trong handler:

```tsx
if (changedVoice || changedText) {
  setFailure('Hãy lưu bản dịch, tạo lại audio và nghe thử các thay đổi trước khi phát hành.');
  return;
}
```

Giọng thay thế mặc định cho bản cũ không bị tính là người dùng đã đổi giọng. E2E kiểm tra sửa/khôi phục nội dung, giọng và dịch vụ sau AUDIO_READY.

Sau khi sửa, reviewer độc lập đã đọc lại diff frontend/backend và xác nhận không còn phát hiện cần xử lý trong phạm vi thay đổi này.

## 4. Luồng hoạt động

```mermaid
flowchart TD
  A[Admin mở Dịch & lồng giọng] --> B[Dịch và sửa bản dịch]
  B --> C[Chọn Azure hoặc Google và giọng tiếng Việt]
  C --> D[Lưu bản dịch và chuẩn bị audio]
  D --> E[Lưu voice và các phần PENDING vào D1]
  E --> F[Admin bấm tạo audio]
  F --> G[Kiểm tra admin, Origin, cấu hình và giọng đã lưu]
  G --> H[Gọi đúng API để lấy PCM 24 kHz]
  H --> I[Lưu phần audio vào R2, đánh dấu DONE]
  I --> J{Còn phần chưa xong?}
  J -- Có --> F
  J -- Không --> K[Ghép WAV và nghe thử]
  K --> L[Phát hành bằng hệ thống chương hiện có]
  H -- Lỗi --> M[Giữ phần chờ, lưu thông báo lỗi]
  M --> F
```

## 5. Cấu hình để chạy thật

Trong Environment variables của **đúng Site mới**, thêm:

| Key | Secret | Giá trị cần lấy |
|---|---|---|
| `AZURE_SPEECH_KEY` | Có | Key của resource Azure Speech |
| `AZURE_SPEECH_REGION` | Không bắt buộc | Region code đúng với resource, ví dụ `southeastasia` |
| `GOOGLE_TTS_API_KEY` | Có | API key Google Cloud được phép gọi Cloud Text-to-Speech |

Azure: tạo Speech resource, chọn tier **F0**, vào Keys and Endpoint để lấy key/region. Google: chọn project, bật Cloud Text-to-Speech API và billing, tạo API key và giới hạn key cho Cloud Text-to-Speech API. Không dùng giới hạn HTTP referrer của browser cho lời gọi server. Không nhập key vào source, Git hoặc gửi trong báo cáo.

Sau khi lưu biến môi trường, cần triển khai lại để runtime nhận cấu hình mới. Có thể cấu hình một dịch vụ trước, dịch vụ còn lại vẫn hiện nhưng nút tạo của nó bị khóa.

Theo bảng giá kiểm tra ngày 03/11/2026: Azure F0 có 500.000 ký tự/tháng; Google WaveNet có 4 triệu ký tự/tháng và tính tiền khi vượt mức. Website không đọc được số dư/thanh toán chỉ từ việc có key; không có cơ chế bảo đảm “miễn phí không giới hạn”. Quản lý quota/billing tại nhà cung cấp.

## 6. Database, bảo mật và đơn giản hóa

- Không thêm bảng/migration/dependency; giữ nguyên D1/R2, session và phân quyền.
- Bỏ adapter và cấu hình CosyVoice trong source; bản nháp VieNeu không được đưa vào bản phát hành này.
- Giữ cột `voice_instructions` để không phải thay schema/dữ liệu lịch sử; không còn ô hướng dẫn giọng gây hiểu nhầm. Khi chuẩn bị bản mới, giá trị đó là chuỗi rỗng.
- Domain API cố định; không nhận endpoint từ browser. Không theo redirect; mỗi request có timeout 120 giây.
- API trả trạng thái cấu hình dạng boolean, không trả key. Giữ admin và same-origin check tại server.
- Không tự retry vô hạn, không tự chuyển provider và không thêm registry/service layer rỗng.
- Runtime còn biến `COSYVOICE_TTS_MODEL` cũ; code mới không đọc hay sử dụng biến này. Không sửa secret Groq/Gemini.

## 7. Kiểm thử

| Kiểm tra | Kết quả |
|---|---|
| `npm run typecheck` | PASS sau khi sửa TS18047 ở callback đọc resource |
| `npm run lint` | PASS, 0 warning |
| `npm run test:coverage` | 21 tệp, 215 tests PASS; lines 95,4%, branches 83,93% |
| Unit/integration/API riêng TTS | 57 tests PASS; không gọi mạng thật |
| `node <Sites plugin>/scripts/build-site.mjs` | PASS |
| `npm run test:e2e -- tests/e2e/full-coverage.spec.ts --grep "E-PRODUCTION-UI\|E-TTS-UI"` | 10/10 PASS, gồm cả desktop và mobile |
| E2E chụp giao diện hai dịch vụ | 4/4 PASS; đã xem ảnh desktop/mobile, không phát hiện lỗi bố cục mới |
| `git diff --check` | PASS sau khi bỏ dòng trắng cuối types.ts |

Fixture kiểm thử gồm Azure PCM, Google WAV có metadata JUNK kích thước lẻ, WAV bị cắt, sai format/rate/channels, base64 hỏng, input UTF-8 quá lớn, quota, khóa thiếu, ràng buộc admin/CSRF, tiếp tục bỏ qua phần DONE, giữ giọng đã lưu, audio cũ và phát hành. Dữ liệu QA chỉ nằm trong SQLite/R2 giả lập hoặc `.qa/state`, không đưa lên Site/GitHub.

Gitleaks chưa có trong môi trường này. Kiểm tra tên tệp có mẫu key Groq/Google/OpenAI/private-key bằng `git grep -I -l -E` trên source tracked không tìm thấy kết quả; đọc diff và tệp mới chỉ có cấu hình rỗng và khóa giả lập. Đây là kiểm tra thủ công, không thay thế Gitleaks. Không gọi synthesis thật hoặc phát sinh phí dịch vụ trong kiểm thử.

## 8. Triển khai và Git

- Base source: `73da0dec160902331b4ede1fb139cd59c43e3994` (Site version 9).
- Source commit nội bộ Sites: `ba65d3dce7f097cd9a89863d1a5849dc1ab2797c`.
- Site version: **10**, version ID `appgprj_6ad9b1fa20a8819194dda408d0643cf7~appgver_1c7c439c86608191ba956daedacf03ab`.
- Deployment: `appgdep_6ae9d02a6f788191bcb7c614a1efa045`, **succeeded**, environment revision **28**.
- URL do dịch vụ triển khai trả về: `https://ghien-audio-moi.merindatyolariwin48b.chatgpt.site`.
- Checkout active đã đồng bộ cùng source commit. Phần kết quả triển khai này bổ sung vào báo cáo local sau publication; phiên bản báo cáo trong commit đã gồm code, review và kiểm thử trước triển khai.
- Không push GitHub ngoài lịch; yêu cầu này chỉ cập nhật Site. Không sửa lịch automation hoặc audience.

## 9. Giới hạn

- Chưa có API key Azure/Google, nên chưa kiểm tra giọng thật hoặc điều kiện tài khoản/region thực tế.
- Dịch vụ TTS không phụ thuộc máy cá nhân, nhưng quy trình tạo nhiều phần hiện dùng vòng lặp trên tab quản trị. Giữ tab mở khi tạo; nếu đóng tab/tắt máy, phần đã xong vẫn lưu và mở lại có thể tiếp tục. Chưa thêm worker chạy toàn bộ công việc nền khi browser đóng.
- Chưa có khóa job chống hai tab/admin bấm tạo cùng lúc. Tránh chạy cùng một công việc đồng thời. Đây là giới hạn pipeline sẵn có, không thêm hệ thống hàng đợi trong lượt này.
- Audio kiểm thử là mẫu giả lập, không đánh giá phát âm hay chất lượng giọng.

## 10. Tài liệu đối chiếu

- [Azure Speech REST](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/rest-text-to-speech)
- [Azure quota](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/speech-services-quotas-and-limits)
- [Azure giá F0](https://azure.microsoft.com/en-us/pricing/details/speech/)
- [Google synthesize REST và WAV LINEAR16](https://docs.cloud.google.com/text-to-speech/docs/reference/rest/v1/text/synthesize)
- [Google giới hạn 5.000 byte](https://docs.cloud.google.com/text-to-speech/quotas)
- [Google giá WaveNet](https://cloud.google.com/text-to-speech/pricing)
