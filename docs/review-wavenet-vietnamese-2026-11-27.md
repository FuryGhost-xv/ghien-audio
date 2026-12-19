# Báo cáo code: dùng Google WaveNet với nội dung tiếng Việt

Ngày: 27/11/2026, giờ Việt Nam.

## 1. Yêu cầu và phần thực sự thay đổi

Yêu cầu: tích hợp thử WaveNet vào phần tạo giọng trên trang quản trị.

Source hiện tại đã có adapter gọi Google Cloud Text-to-Speech, bốn giọng WaveNet A/B/C/D, chia đoạn, ghép WAV, nghe thử và phát hành. Lần này dùng lại các phần đó. Điểm thiếu là giao diện chỉ cho nội dung đi qua bước dịch trước khi tạo giọng.

Sau sửa, quản trị viên có thể chọn **Tiếng Việt**, dán nội dung có sẵn, biên tập rồi tạo audio trực tiếp. Công việc mới ưu tiên **WaveNet D · Nam**. Công việc đã chuẩn bị audio vẫn giữ giọng đã lưu. Nguồn tiếng Trung/Anh/Nhật/Hàn vẫn đi qua luồng dịch cũ.

Khi bắt đầu công việc, cấu hình production revision 29 chưa có `GOOGLE_TTS_API_KEY`. Các secret khác được dịch vụ che giá trị; không suy ra khóa thiếu từ giá trị `null` của secret. Không thay khóa Gemini/Groq hoặc dùng chúng cho TTS.

## 2. Tệp và công dụng

| Tệp | Thay đổi |
|---|---|
| `features/production/types.ts` | Nhãn Google WaveNet và giọng mặc định dùng chung |
| `features/production/server/studio.ts` | Nội dung Việt được lưu ở bước sẵn sàng biên tập, không tạo đoạn dịch |
| `features/production/components/studio.tsx` | Chọn tiếng Việt, hướng dẫn và mặc định WaveNet; giữ giọng đã chuẩn bị |
| `tests/api/production.test.ts` | Kiểm tra API khi thiếu khóa và không gọi mạng |
| `tests/integration/production.test.ts` | Nội dung Việt → WaveNet giả lập → WAV → phát hành |
| `tests/e2e/full-coverage.spec.ts` | Kiểm tra UI mới và cập nhật kỳ vọng mặc định trong test cũ |

Không sửa `server/speech.ts`, routes, schema, migration hoặc thư viện ứng dụng.

## 3. Code trước và sau

### 3.1. Giọng mặc định

Vị trí: `features/production/types.ts` và `features/production/components/studio.tsx`.

Trước, server và UI lấy phần tử đầu tiên của danh sách, tức giọng Azure Hoài Mỹ. Sau, WaveNet D có một định nghĩa dùng chung và được tái sử dụng trong danh sách:

```ts
export const defaultProductionVoice={
 id:'google:vi-VN-Wavenet-D',provider:'google',name:'vi-VN-Wavenet-D',label:'WaveNet D · Nam',
} as const;
```

UI chọn mặc định theo dịch vụ có cấu hình:

```ts
const preferredVoice = voiceProviders.google
  ? defaultProductionVoice
  : productionVoices.find(item => voiceProviders[item.provider]) || defaultProductionVoice;
```

Nếu chỉ Azure có cấu hình, UI vẫn chọn Azure. Nếu chưa cấu hình dịch vụ nào, UI hiển thị WaveNet D và khóa nút gọi tạo giọng. Có key chỉ biểu thị cấu hình hiện diện, không chứng minh key hợp lệ hoặc còn quota.

Đoạn có sẵn sau đây tiếp tục giữ giọng của các công việc đã chuẩn bị:

```ts
const initialVoice = loaded.totalParts > 0 && savedVoice
  ? savedVoice
  : preferredVoice;
setVoice(initialVoice.id);
```

### 3.2. Bỏ bước dịch cho nội dung tiếng Việt

Vị trí: `features/production/server/studio.ts`, hàm `createProject`.

Trước:

```ts
const chunks = splitProductionText(input.sourceText, 6_000);
```

Mọi ngôn ngữ đều tạo đoạn dịch, `translated_text` rỗng và trạng thái dùng mặc định `DRAFT` của database.

Sau:

```ts
const vietnamese = input.sourceLanguage === 'Tiếng Việt';
const chunks = vietnamese ? [] : splitProductionText(input.sourceText, 6_000);
```

Lệnh INSERT thêm hai cột đã tồn tại là `translated_text` và `status`; các giá trị tương ứng:

```ts
input.sourceLanguage, input.sourceText, vietnamese ? input.sourceText : '',
vietnamese ? 'TRANSLATED' : 'DRAFT', defaultProductionVoice.id, user.id, now, now,
```

Ở đây `TRANSLATED` dùng lại trạng thái sẵn sàng biên tập/tạo giọng. Không có lời gọi dịch vụ dịch. Nội dung đã đi qua validation hiện có: trim, tối thiểu 1 và tối đa 20.000 ký tự. Tiếng Việt không tạo bản ghi trong `production_chunks`; nguồn khác giữ cách chia đoạn cũ.

Guard có sẵn trong `translateNext` từ chối bản đã có `translatedText` bằng HTTP 409 trước khi gọi dịch vụ. Vì vậy gọi thẳng API cũng không dịch lại nội dung Việt đã lưu theo luồng mới.

### 3.3. Giao diện nhập liệu

Vị trí: `features/production/components/studio.tsx`.

Trước:

```tsx
const [language, setLanguage] = useState('Tiếng Trung');
```

Sau:

```tsx
const [language, setLanguage] = useState('Tiếng Việt');
```

Danh sách ngôn ngữ thêm Tiếng Việt. Ô nhập đổi gợi ý theo lựa chọn. Với nguồn Việt, editor dùng nhãn `Nội dung tiếng Việt`, tiến độ bước đầu là `Có sẵn tiếng Việt`; không hiện `Dịch 0/0` hoặc nút dịch. Cảnh báo thiếu Groq/Gemini chỉ hiện khi form chọn nguồn cần dịch.

Phần hướng dẫn cũng nói rõ phải giữ tab mở khi đang tạo audio. File đã lưu trên website tiếp tục nghe được sau khi tắt máy; việc xử lý các đoạn chưa bắt đầu không phải tác vụ chạy nền tự động.

## 4. Luồng xử lý

1. ADMIN mở **Dịch & lồng giọng**, chọn truyện, số chương, nguồn Tiếng Việt và dán nội dung.
2. POST `create` qua kiểm tra quyền ADMIN và same-origin hiện có; D1 lưu nguồn và bản biên tập cùng nội dung, trạng thái `TRANSLATED`, không gọi Google/Groq/Gemini.
3. Quản trị viên chỉnh nội dung, chọn WaveNet A/B/C/D và bấm lưu/chuẩn bị. Luồng cũ chia tối đa 1.000 ký tự/đoạn, lưu các phần chờ vào D1.
4. Chỉ khi bấm **Tạo toàn bộ audio**, server đọc `GOOGLE_TTS_API_KEY` và gọi endpoint cố định `https://texttospeech.googleapis.com/v1/text:synthesize`.
5. Adapter cũ kiểm tra WAV PCM mono 16 bit/24 kHz; lưu phần tạm vào R2, rồi stream ghép thành WAV để nghe thử. Khi lỗi quota, giữ các đoạn DONE và cho tiếp tục các đoạn còn lại; không tự đổi nhà cung cấp.
6. Sau khi nghe thử, quản trị viên bấm **Phát hành chương**. Luồng phát hành hiện có liên kết audio vào chương. Tạo bản sản xuất hoặc chuẩn bị audio không tự xuất bản chương.

Đầu ra hiện là **WAV**, không phải MP3. Không thêm bộ chuyển mã trong lần này.

## 5. Cấu hình để thử Google thật

1. Tạo/chọn project Google Cloud và bật billing.
2. Bật Cloud Text-to-Speech API.
3. Tạo API key, giới hạn API key cho Cloud Text-to-Speech API. Không dùng giới hạn HTTP referrer của browser cho lời gọi từ server.
4. Thêm key ở biến môi trường Site: `GOOGLE_TTS_API_KEY`, bật Secret. Không đưa key vào source, Git hoặc báo cáo.
5. Áp dụng cấu hình bằng một lần triển khai Site. Mở tab quản trị, tạo một đoạn ngắn rồi nghe thử giọng.

Theo bảng giá Google được kiểm tra ngày 27/11/2026, WaveNet có 4 triệu ký tự miễn phí/tháng; vượt mức được tính phí. Web không tự đọc số dư Google và không bảo đảm giới hạn chi tiêu bằng việc chỉ có key.

Nguồn: [thiết lập Google Cloud TTS](https://docs.cloud.google.com/text-to-speech/docs/get-started), [bảng giá](https://cloud.google.com/text-to-speech/pricing), [giọng tiếng Việt](https://docs.cloud.google.com/text-to-speech/docs/list-voices-and-types).

## 6. Review và đơn giản hóa

- Root đọc diff cuối; một agent khác review độc lập thay đổi mới và không phát hiện vấn đề cần sửa.
- Dùng lại adapter, route, trạng thái, D1/R2 và cơ chế tiếp tục hiện có. Không thêm provider registry, queue, bảng, migration, SDK hoặc dependency.
- Giọng WaveNet D được định nghĩa một lần, UI và server dùng chung. Không đổi giọng công việc đã chuẩn bị.
- Các kiểm tra quyền ADMIN, Origin, danh sách giọng cho phép và bảo vệ secret giữ nguyên.
- Chỉ có thay đổi hành vi và test liên quan; không refactor định dạng toàn bộ module, không tuyên bố có cải thiện tốc độ đo được.
- Giới hạn có sẵn: nhiều tab cùng chuẩn bị/tạo audio cho một công việc có thể gây cạnh tranh ghi dữ liệu. Lần này không sửa cơ chế đồng thời; nên thao tác một tab/công việc.

## 7. Kiểm thử

| Lệnh/kiểm tra | Kết quả |
|---|---|
| `npm run typecheck` | PASS |
| `npm test` | PASS: 23 tệp, 234 tests |
| `node <Sites plugin>/scripts/build-site.mjs` | PASS |
| `npm run security:secrets` với `GITLEAKS_BIN` trỏ Gitleaks 8.30.1 | PASS: working tree và lịch sử 119 commits không phát hiện secret |
| `git diff --check` | PASS |
| E2E desktop cho production, WaveNet, Azure và admin | PASS: 7/7 |
| E2E mobile với QA database mới | PASS: 7/7, 25,3 giây |

Test API/integration dùng SQLite/R2 và transport giả lập, không gọi Google thật. Test mới kiểm tra giữ nguyên nội dung Việt, không tạo đoạn dịch, không gọi mạng khi tạo/lưu, chặn thiếu key bằng 409, không làm mất đoạn chờ, payload chọn đúng WaveNet D, WAV đúng byte và phát hành chương. Test cũ giữ kiểm tra dịch nguồn khác, quyền truy cập, secret không rò rỉ, quota và tiếp tục.

Các lần chạy đầu gặp vấn đề môi trường QA: sandbox chặn metadata mạng của Wrangler; sau đó thiếu Chromium của Playwright. Đã chạy QA ngoài sandbox và cài Chromium headless vào thư mục công cụ QA của workspace; không thay dependency của ứng dụng.

Lượt chạy chung desktop/mobile có 10 ca đạt và 4 ca mobile bị chặn ngay lúc đăng nhập do cùng tài khoản QA vượt giới hạn 10 lần/15 phút. Đã đọc snapshot xác nhận thông báo này, không nới cơ chế bảo vệ đăng nhập. Desktop đạt đủ 7 ca; chạy lại riêng mobile với `.qa/state` mới đạt đủ 7 ca còn lại. Tổng cộng 14 kịch bản khác nhau được xác minh. Đã xem ảnh desktop/mobile; test kiểm tra không tràn ngang ở luồng WaveNet.

Các lệnh E2E đã chạy sau khi cài Chromium:

```text
npx playwright test tests/e2e/full-coverage.spec.ts --grep 'E-WAVENET-VI|E-TTS-UI|E-PRODUCTION-UI|E-ADMIN:'
npx playwright test tests/e2e/full-coverage.spec.ts --project mobile --grep 'E-WAVENET-VI|E-TTS-UI|E-PRODUCTION-UI|E-ADMIN:'
```

Môi trường QA dùng `PLAYWRIGHT_BROWSERS_PATH` trỏ thư mục Chromium trong workspace, `QA_SCREENSHOT_DIR=outputs/wavenet-20261127`. Ảnh, trace, database QA, node_modules và bản build được ignore, không đưa vào Git source.

## 8. Triển khai, Git và giới hạn

- Base source nội bộ: `2c02c63eab67d340d666ac98aefb7cd8e3bb862e`, production trước sửa: Site version 17.
- Mục tiêu xuất bản: Site hiện tại `appgprj_6ad9b1fa20a8819194dda408d0643cf7`, giữ quyền truy cập công khai.
- Kết quả triển khai được ghi sau khi dịch vụ trả trạng thái cuối. Không coi build thành công là đã xuất bản.
- Không cập nhật GitHub trong yêu cầu này. Internal Sites source và GitHub mirror là hai kho riêng.
- Không nhập nội dung hoặc dữ liệu kiểm thử lên production, không sửa chương 1 đã có của Đấu Phá Thương Khung.
- Chưa có khóa Google khi bắt đầu nên chưa xác minh audio thật, chất giọng, hạn mức tài khoản hoặc billing thực tế. Không khẳng định WaveNet giống giọng video đã gửi.
