# Báo cáo code: sửa kết nối TTS trên Cloudflare Workers

Ngày tiếp tục: 28/11/2026, giờ Việt Nam.

## 1. Vấn đề thực tế

Tiếp tục yêu cầu thử Gemini TTS. Phần tích hợp và giao diện đã được xuất bản ở Site version 19; xem [báo cáo tích hợp](review-gemini-tts-2026-11-27.md).

Khi bấm **Nghe thử Gemini** thật, API `/api/admin/production` trả 502 sau khoảng 209 ms. Request ID trong log: `21b6832d065c1f2fc0f31f04a765da0a`. Giao diện báo không kết nối được Gemini. Lúc đó chưa tạo được audio thật.

Nguyên nhân nằm ở helper gọi TTS chung: `redirect: 'error'` được Node chấp nhận nhưng Workerd không hỗ trợ và ném TypeError trước khi gọi mạng. Kiểm thử HTTP giả lập trước đó không phát hiện sự khác biệt runtime này. Đã tái hiện bằng Workerd thật; `AbortSignal.timeout(120000)` vẫn hoạt động.

Nguồn đối chiếu: [Cloudflare Request — redirect](https://developers.cloudflare.com/workers/runtime-apis/request/).

## 2. Code trước và sau

Tệp `features/production/server/speech.ts`, hàm `requestSpeech`.

Trước:

```ts
...init, redirect: 'error', signal: AbortSignal.timeout(120_000),
```

Sau:

```ts
...init, redirect: 'manual', signal: AbortSignal.timeout(120_000),
```

Đây là thay đổi một dòng trong helper dùng chung cho cả ba nhà cung cấp. Không thêm cách gọi riêng cho Gemini.

Guard có sẵn tiếp tục xử lý phản hồi:

```ts
if (response.ok) return response;
```

Phản hồi 3xx không có `ok`, nên bị từ chối bằng HTTP 502 theo nhánh lỗi hiện có. Code không đọc hoặc gọi tiếp `Location`. Khóa API không được chuyển sang máy chủ đích của redirect. Giữ timeout, kiểm tra WAV, xử lý quota và danh sách giọng hiện có.

## 3. Tệp và kiểm thử bổ sung

- `tests/unit/production-ai.test.ts`: cập nhật kỳ vọng `manual`; thêm ba trường hợp 302 cho Azure, WaveNet và Gemini. Mỗi trường hợp chỉ được gọi đúng một lần tới endpoint đã chọn.
- `scripts/test-speech-workerd.mjs`: kiểm thử bằng Miniflare/Workerd thật và import trực tiếp `createVoicePcm`. Mọi outbound đều bị chặn bởi transport giả lập; chỉ dùng khóa fixture.

Đoạn kiểm tra redirect trong script:

```js
assert.equal(result.ok, false);
assert.equal(result.status, 502);
assert.match(result.message, /HTTP 302/);
assert.deepEqual(calls, [endpoints[provider]], 'Never follow redirect or forward provider credentials');
```

Script tái hiện lỗi cũ trước khi có outbound, rồi kiểm tra gọi từng provider với `manual`, giải mã đúng PCM và từ chối redirect. Lấy compatibility date/flags từ `dist/server/wrangler.json` để khớp bản build; đây là sửa nhỏ sau review độc lập phát hiện bản nháp test dùng ngày runtime khác.

## 4. Luồng sau sửa

ADMIN bấm nghe mẫu → kiểm tra quyền/Origin → helper tạo request hợp lệ trên Workerd → Gemini xử lý → kiểm tra kết quả hoàn chỉnh và WAV → trả mẫu về player. Với audio chương, luồng D1/R2 và phát hành giữ nguyên.

Nút nghe mẫu vẫn chỉ gửi câu có sẵn, không tạo chương hoặc ghi mẫu vào D1/R2. Chưa gửi video tham chiếu hoặc nhân bản giọng.

## 5. Review và phạm vi

Đã đọc diff cuối. Agent frontend review độc lập thay đổi helper, unit test và script runtime do root/agent khác viết. Không có phát hiện cần chặn phát hành. Góp ý về compatibility date của test đã được xử lý bằng cách đọc cấu hình build.

Không thêm thư viện, SDK, tên biến môi trường, migration, bảng hoặc tầng service. Không thay tài khoản hoặc billing. Đã đặt lại secret `GEMINI_API_KEY` bằng đúng khóa thử nghiệm người dùng cung cấp (environment revision 30), không ghi giá trị vào source. Không có thay đổi CSS/giao diện ở bản sửa runtime này.

## 6. Kiểm tra phản hồi 400 sau khi kết nối hoạt động

Lần thử thật trên version 20 đã nhận phản hồi HTTP 400 từ Gemini, thay cho lỗi runtime trước khi gọi mạng. Bổ sung phân loại lỗi trong `requestSpeech` để xác định bước cần sửa mà không trả lỗi thô hoặc khóa cho browser.

```ts
const invalidKey = Array.isArray(body?.error?.details) && body.error.details.some(item =>
  ['API_KEY_INVALID', 'API_KEY_EXPIRED'].includes(item?.reason || ''));
if (invalidKey || /API key not valid|API key expired/i.test(message)) {
  throw new HttpError(`${label}: khóa API không hợp lệ hoặc đã hết hiệu lực. Hãy kiểm tra lại khóa của dịch vụ.`, 409);
}
```

Lỗi khóa dùng thông báo cố định. Với `INVALID_ARGUMENT` hoặc `FAILED_PRECONDITION`, chỉ lấy message, xóa các khóa đã cấu hình và chuỗi giống token dài, giới hạn 300 ký tự; không trả body/details/headers thô. Lỗi vị trí máy chủ dùng thông báo tiếng Việt cố định. Lỗi khác giữ thông báo HTTP chung. Chỉ ADMIN có quyền gọi endpoint này.

```ts
if (/User location is not supported|free tier is not available in your country/i.test(message)) {
  throw new HttpError(`${label} chưa hỗ trợ vị trí máy chủ hiện tại với gói đang dùng.`, 409);
}
if (['INVALID_ARGUMENT', 'FAILED_PRECONDITION'].includes(body?.error?.status || '') && message) {
  const hint = [config.azureSpeechKey, config.googleTtsApiKey, config.geminiTtsApiKey]
    .reduce<string>((text, key) => key ? text.replaceAll(key, '[đã ẩn]') : text, message)
    .replace(/[A-Za-z0-9_.+=\/-]{20,}/g, '[đã ẩn]').slice(0, 300);
  throw new HttpError(`${label}: ${hint}`, 502);
}
```

Unit test kiểm tra khóa hỏng/hết hiệu lực, thông báo vị trí, hai status Google và che khóa/token. Typecheck phát hiện accumulator của `reduce` có thể undefined do danh sách khóa tùy chọn; đã chỉ rõ kiểu chuỗi, không thêm trạng thái hoặc helper mới.

### Xác minh trực tiếp và rút gọn payload

Đã dùng khóa thử nghiệm người dùng cung cấp, truyền qua stdin ẩn, không ghi khóa vào tệp/source/argv. GET danh sách model trả 200 và liệt kê model Gemini 3.8 TTS. POST với payload cũ vẫn trả 400, chỉ có thông báo `INVALID_ARGUMENT` chung, nên chưa thể quy lỗi cho khóa.

Hai phép thử tiếp theo:

- Payload tối thiểu: HTTP 200, `finishReason: STOP`, `audio/wav`.
- Payload tối thiểu có thêm `speechMetadata`: HTTP 200, `finishReason: STOP`, `audio/wav`.

Trường ép định dạng `generationConfig.responseFormat` trong payload đang dùng gây lỗi 400. Đã bỏ trường này và dùng WAV mặc định của Gemini 3.8. Nội dung và chỉ dẫn giọng vẫn tách riêng. Body cuối chỉ gồm `contents`, `responseModalities` và `speechConfig`.

File mẫu thật Charon được kiểm tra bằng Python wave: mono, 24.000 Hz, 16 bit, dài 3,79 giây, 189.628 byte. Lưu ngoài checkout trong thư mục artifacts, không đưa audio vào source Git. Parser vẫn kiểm tra định dạng thực tế thay vì tin vào mặc định; các chunk metadata trong WAV được xử lý đúng.

Đã bỏ nhánh chẩn đoán tên trường và hai test đi kèm vì không cần cho cách gọi cuối. Giữ thông báo khóa không hợp lệ/hết hiệu lực. Unit test và Workerd test xác nhận không gửi lại trường `responseFormat`.

Gọi trực tiếp đúng câu mẫu, chỉ dẫn tiếng Việt và JSON UTF-8 của web cũng trả 200/audio WAV. Tuy nhiên Site version 22 với environment revision 30 vẫn trả HTTP 400. Vì vậy chưa kết luận tính năng đã chạy thành công trên web; bước tiếp theo kiểm tra thông báo Google đã được che thông tin nhạy cảm để phân biệt lỗi cấu hình và vị trí máy chủ.

## 7. Kết quả kiểm thử

| Kiểm tra | Kết quả |
|---|---|
| `npm test -- --reporter=dot` sau bổ sung chẩn đoán an toàn | PASS: 23 tệp, 270 tests |
| `npm run typecheck` sau phân loại lỗi | PASS |
| `node <Sites plugin>/scripts/build-site.mjs` sau sửa redirect/phân loại lỗi | PASS |
| `node --import ./scripts/sites-env.mjs scripts/test-speech-workerd.mjs` | PASS; đã chạy lại sau khi đồng bộ compatibility date/flags |
| 18 E2E desktop/mobile | Đã đạt ở bản tích hợp version 19; không đổi UI trong phần sửa runtime/phân loại lỗi |
| `git diff --check` | PASS |
| Gitleaks 8.30.1 | PASS: working tree và lịch sử 124 commits không phát hiện secret; dùng `GITLEAKS_BIN` trỏ executable có sẵn |

Workerd test dùng loopback cục bộ, outbound giả lập. Kết quả này chứng minh tương thích runtime và chặn redirect, chưa chứng minh Google chấp nhận khóa/model/quota thật. Việc thử Google thật được ghi sau triển khai.

Lần chạy Workerd trong sandbox bị `EACCES` khi kết nối loopback; đã chạy lại cùng test ngoài sandbox và đạt. Review độc lập bổ sung không thấy lỗi cần chặn phát hành ở nhánh hint. Giới hạn: che khóa cấu hình và token dài không phải bộ lọc bảo đảm che mọi thông tin nhạy cảm chưa biết; vì vậy chỉ trả message của hai status cho ADMIN, không trả JSON/details thô.

## 8. Source, triển khai và giới hạn

- Base source: `c2ad5e6ee54a8786d4e12a0959b32e160b01414c`, Site version 19.
- Site hiện tại: `appgprj_6ad9b1fa20a8819194dda408d0643cf7`.
- Xuất bản qua kho nội bộ Sites; không cập nhật GitHub trong yêu cầu này. Giữ quyền truy cập công khai và các báo cáo local đang sửa.
- Kết quả triển khai và lần nghe thử thật được bổ sung khi dịch vụ/browser trả kết quả. Chưa tuyên bố tạo giọng thật thành công chỉ dựa trên build/test.
- Hạn mức Gemini Free Tier phụ thuộc project/model. Bản sửa không bật thanh toán, nâng hạng hoặc tự chuyển sang dịch vụ trả phí.
