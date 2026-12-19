# Báo cáo code: tích hợp SpeechifyAI — 30/11/2026

## 1. Yêu cầu và phạm vi

Thêm SpeechifyAI để thử tạo giọng tiếng Việt trong trang quản trị Ghiền Audio. Dùng workflow Ponytail: mở rộng adapter và giao diện hiện có, không thêm SDK, hàng đợi, bảng database hoặc API riêng cho từng giọng.

Source gốc đã đồng bộ từ Site `appgprj_6ad9b1fa20a8819194dda408d0643cf7`, commit `be702535a4f9acea28a8ddc752b4a5b4cefba143`, version 28. Triển khai qua kho nguồn nội bộ Sites; yêu cầu này không cập nhật GitHub. Bản GitHub chờ từ 29/11 được giữ nguyên.

Kết quả: SpeechifyAI xuất hiện trong danh sách dịch vụ, có nút nghe mẫu Thanh Diệp và bốn giọng tiếng Việt: Thanh Diệp, Khánh, Dung, An Nhiên. Có trạng thái thiếu key, thông báo quota và luồng tiếp tục sau lỗi. Giọng của audio đã chuẩn bị không bị tự đổi.

## 2. Các tệp đã sửa

| Tệp | Công dụng |
| --- | --- |
| `features/production/types.ts` | Thêm provider speechify và danh sách bốn giọng đã đối chiếu tài liệu |
| `features/production/server/speech.ts` | Gọi API Speechify, kiểm tra đầu vào/đầu ra và xử lý hết hạn mức |
| `features/production/server/routes.ts` | Đọc key từ môi trường server, mở rộng nghe mẫu có xác thực |
| `cloudflare-env.d.ts`, `.env.example` | Khai báo tên biến SPEECHIFY_API_KEY, không ghi giá trị key |
| `features/production/components/studio.tsx` | Chọn dịch vụ/giọng, nghe mẫu và hướng dẫn cấu hình |
| `app/globals.css` | Dịch vụ tự chia cột, nút nghe mẫu xuống hàng trên màn nhỏ |
| `tests/unit/production-ai.test.ts` | Request, SSML, Unicode, WAV sai, quota, không lộ key hoặc chuyển hướng |
| `tests/api/production.test.ts` | Quyền, nghe mẫu không ghi dữ liệu, lưu audio và phát hành |
| `scripts/test-speech-workerd.mjs` | Kiểm tra adapter trên workerd với upstream giả lập |
| `tests/e2e/speechify.spec.ts` | Kiểm tra UI thiếu key và luồng tạo/nghe/phát hành trên desktop/mobile |

## 3. Danh sách dịch vụ và giọng

Trước:

```ts
export type SpeechProvider='azure'|'google'|'gemini';
```

Sau:

```ts
export type SpeechProvider='azure'|'google'|'gemini'|'speechify';
```

Giọng Speechify thêm vào danh sách dùng chung:

```ts
{id:'speechify:thanh-diep',provider:'speechify',name:'thanh-diep',label:'Thanh Diệp · Nữ'},
{id:'speechify:lam',provider:'speechify',name:'lam',label:'Khánh · Nam'},
{id:'speechify:ngon',provider:'speechify',name:'ngon',label:'Dung · Nam'},
{id:'speechify:an-nhien',provider:'speechify',name:'an-nhien',label:'An Nhiên · Nữ'},
```

`id` được lưu cùng bản sản xuất. `name` là voice_id thật của Speechify; không suy ra ID từ tên hiển thị. Server chỉ nhận giọng trong danh sách này. Các giọng Azure/Google/Gemini và default cũ được giữ để bản sản xuất cũ tiếp tục đọc được.

## 4. Từ văn bản đến WAV

Trong `speech.ts`, thêm một nhánh vào `createVoicePcm`. Luồng chia đoạn hiện có dùng đoạn tối đa 1.000 ký tự; adapter vẫn tự chặn quá 2.000 Unicode code points để bảo vệ khi được gọi riêng:

```ts
if (!input.trim() || [...input].length > 2_000) {
  throw new HttpError('SpeechifyAI nhận từ 1 đến 2.000 ký tự mỗi đoạn.', 400);
}
```

Request thực tế:

```ts
const response = await requestSpeech(config, 'https://api.speechify.ai/v1/audio/speech', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${config.speechifyApiKey}`,
    'Content-Type': 'application/json', 'Speechify-Version': '2026-09-30',
  },
  body: JSON.stringify({
    input: `<speak>${escapeXml(input)}</speak>`,
    voice_id: voice.name, model: 'simba-3.5', language: 'vi-VN', output_format: 'wav_24000',
  }),
}, label);
```

Dùng lại `escapeXml` để các dấu &, <, >, dấu nháy trong truyện được đọc như văn bản, không trở thành lệnh SSML. Model và ngôn ngữ được chỉ định rõ; không phụ thuộc model mặc định của nhà cung cấp.

Request dùng chung timeout 120 giây và `redirect: 'manual'`; không theo chuyển hướng để tránh gửi key sang host khác. Không tự thử lại hoặc đổi sang dịch vụ khác khi thất bại.

Kiểm tra phản hồi trước khi lấy PCM:

```ts
const result = await response.json() as { audio_data?: string; audio_format?: string; output_format?: string };
if (result.audio_format !== 'wav' || result.output_format !== 'wav_24000'
  || typeof result.audio_data !== 'string' || !result.audio_data) throw new Error('Missing WAV');
pcm = wavePcm(result.audio_data, label);
```

`wavePcm` có sẵn kiểm tra RIFF, kích thước chunk, mono, 16 bit và sample rate 24 kHz. Không giả định phần audio bắt đầu ở byte 44. Không ghép WAV 48 kHz vào file 24 kHz làm sai tốc độ. Payload sai không được lưu thành audio đã hoàn tất.

Luồng đầy đủ giữ nguyên: quản trị nhập/chỉnh tiếng Việt → chọn Speechify và giọng → lưu/chuẩn bị các đoạn → tạo từng đoạn → lưu PCM vào R2 → ghép WAV → nghe thử → bấm phát hành chương. Chưa có bản chuyển WAV sang MP3 trong thay đổi này.

## 5. Key, nghe mẫu và lỗi

Key chỉ được đọc trong `routes.ts`:

```ts
speechifyApiKey: env.SPEECHIFY_API_KEY,
```

API chỉ trả boolean cấu hình; không gửi key về browser. Form không yêu cầu nhập key vào database. Thêm key ở Environment variables của Site và bật Secret.

Trước, API nghe mẫu chỉ có `preview_gemini`. Sau dùng chung nhánh với `preview_speechify`:

```ts
const action = (raw as { action?: unknown } | null)?.action;
if (action === 'preview_gemini' || action === 'preview_speechify') {
  z.object({ action: z.enum(['preview_gemini', 'preview_speechify']) }).strict().parse(raw);
```

Nhánh này nằm sau `requireAdmin` và `requireSameOrigin`. Speechify đọc câu mẫu cố định bằng Thanh Diệp. Nghe mẫu trả WAV trực tiếp với `private, no-store`; không tạo project, chương hoặc object R2. Nghe mẫu thật vẫn tiêu hao hạn mức Speechify.

HTTP 402 báo hết số dư/hạn mức; 429 báo giới hạn yêu cầu; 401/403 báo kiểm tra key/quyền. Nội dung và đoạn chưa hoàn tất được giữ lại để người quản trị chủ động tiếp tục. Không in lỗi thô có chứa key.

## 6. Giao diện và cách giữ đơn giản

Thay hàm `previewGemini()` bằng `previewVoice(service)`. Hai nút nghe mẫu dùng chung một request/controller, trạng thái bận và player. Khi tạo mẫu mới, mẫu cũ bị bỏ và object URL được thu hồi.

```tsx
headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: `preview_${service}` }),
```

Với bản sản xuất chưa chuẩn bị audio, Speechify được ưu tiên khi đã cấu hình. Khi `totalParts > 0`, vẫn giữ giọng đã lưu; đổi giọng hoặc sửa nội dung phải bấm chuẩn bị lại trước khi tạo/phát hành. Nếu thiếu key, vẫn lưu được bản tiếng Việt và chọn giọng, nhưng không gọi tạo audio.

CSS dùng khả năng grid/flex có sẵn:

```css
.production-service-status { display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:12px; }
.production-preview-actions { display:flex; flex-wrap:wrap; gap:12px; }
```

Không thêm dependency, migration, lớp provider mới hoặc state trùng với dữ liệu đã có. Không đổi quyền, tài khoản, dữ liệu truyện hay hạn mức chống đăng nhập lặp của production.

## 7. Review và kiểm thử

Một reviewer độc lập đã đọc diff runtime và giao diện: không phát hiện lỗi cần chặn triển khai. Xác minh quyền ADMIN/same-origin, key ở server, escape SSML, WAV đúng định dạng, không chuyển hướng/retry/fallback và giữ giọng đã chuẩn bị. Review là tĩnh, không phải thử giọng thật.

| Kiểm tra | Kết quả |
| --- | --- |
| `npm run typecheck` | PASS sau khi bổ sung Env.SPEECHIFY_API_KEY |
| `npm test -- --reporter=dot` | PASS: 24 tệp, 323 tests |
| `npm test -- tests/unit/production-ai.test.ts --reporter=dot` | PASS: 96 tests |
| `npm test -- tests/api/production.test.ts --reporter=dot` | PASS: 14 tests, do agent kiểm thử chạy |
| `node scripts/test-speech-workerd.mjs` | PASS với upstream mock, do agent kiểm thử chạy |
| `node <Sites plugin>/scripts/build-site.mjs` | PASS; Vinext vẫn có thông báo static classification chưa nhận diện hết route |
| `npm run test:e2e -- tests/e2e/speechify.spec.ts` | PASS: 4/4 desktop/mobile, 18,6 giây |
| E2E hồi quy `full-coverage.spec.ts --grep 'E-GEMINI-PREVIEW\|E-WAVENET-VI\|audio sẵn sàng từ giọng cũ'` | PASS: 6/6 desktop/mobile, 18,1 giây |
| `npm run security:secrets` với Gitleaks 8.30.1 | PASS: working tree và 130 commits, không phát hiện secret |
| `git diff --check` | PASS |

E2E mới đăng nhập một lần cho mỗi project trình duyệt rồi dùng lại cookie QA trong bộ test này. Cách đó tránh chạm hạn mức do đăng nhập lặp; không giảm bảo vệ ở production. E2E chỉ chạy localhost, database `.qa/state`, các lời gọi production/TTS được mock. Bộ 42 ca của tác vụ GitHub trước chưa được chạy lại hoặc tuyên bố đã sửa trong thay đổi này.

Root đã xem diff cuối sau kiểm thử. Không còn finding cần sửa trong phạm vi tích hợp này. Kiểm thử không thêm key, không gọi dịch vụ trả phí và không sửa dữ liệu production.

## 8. Cấu hình và giới hạn

1. Mở [SpeechifyAI API Keys](https://platform.speechify.ai/api-keys), tạo key cho API Build.
2. Có thể giới hạn quyền tạo giọng `audio:all`; không cần quyền tạo/xóa giọng cho tích hợp này.
3. Trong Environment variables của Site: Key = `SPEECHIFY_API_KEY`, Value = key vừa tạo, bật Secret và lưu.
4. Vào Quản trị → Dịch & lồng giọng, tải lại rồi bấm Nghe thử SpeechifyAI. Trong chương, chọn SpeechifyAI và giọng trước khi lưu/chuẩn bị audio.

Lần kiểm tra metadata gần nhất trong tác vụ: Site chưa có SPEECHIFY_API_KEY, nên chưa gọi Speechify thật và chưa xác minh chất lượng giọng, quyền key, quota hoặc định dạng WAV của tài khoản thật. Các tests dùng phản hồi giả lập đúng tài liệu. Không giả định có key là dịch vụ sẽ gọi thành công.

Simba 3.5 có tiếng Việt; gói Free hiện công bố 333.000 ký tự/tháng, không cần thẻ, hết quota thì dừng. Số này là thông tin tại ngày báo cáo, không hard-code vào logic ứng dụng. Cần giữ tab mở trong khi chạy vòng tạo các đoạn; audio đã lưu trên server vẫn nghe được khi máy cá nhân tắt.

Nguồn chính thức đã đối chiếu:

- [API tạo speech](https://docs.speechify.ai/build/api-reference/v1/audio/speech)
- [Giọng và ngôn ngữ](https://docs.speechify.ai/build/guides/text-to-speech/language-support)
- [Giới hạn API](https://docs.speechify.ai/build/guides/concepts/api-limits)
- [Định dạng audio](https://docs.speechify.ai/build/guides/concepts/audio-formats)
- [SSML](https://docs.speechify.ai/build/guides/text-to-speech/ssml)
- [Key và xác thực](https://docs.speechify.ai/build/guides/get-started/authentication)
- [Quyền API](https://docs.speechify.ai/build/guides/get-started/service-accounts)
- [Bảng giá](https://speechify.ai/pricing)

## 9. Trạng thái triển khai

- Source commit nội bộ đã đẩy: `3c0183d238809a7e787f12c007feb2a356b94c5d`.
- Saved version **29**: `appgprj_6ad9b1fa20a8819194dda408d0643cf7~appgver_a31c5ad5a3148191a797dc58fb5696b4`.
- Deployment `appgdep_6b0d3194c3148191a983124a73d6b8d2`: **succeeded**, environment revision **30**, giữ chế độ public.
- Web: https://ghien-audio-moi.merindatyolariwin48b.chatgpt.site/admin . Native Sites xác nhận triển khai thành công; yêu cầu mở tab bàn giao được Codex xếp hàng.
- Checkout active đã fast-forward tới commit trên; SHA256 của 11 báo cáo cục bộ có sẵn không đổi. Báo cáo này được bổ sung biên nhận sau xuất bản; không tạo thêm version chỉ để ghi receipt.
- Site chưa có SPEECHIFY_API_KEY ở lần kiểm tra metadata trước triển khai. Không gọi nhà cung cấp thật, không nghe/đánh giá giọng thật. Người dùng cần thêm Secret rồi nghe mẫu trên web.
- Không commit/push GitHub. Bản cập nhật GitHub đang chờ từ 29/11 được giữ riêng, không thay thế bằng tác vụ này.

## 10. Kích hoạt key và kiểm tra phản hồi thật

Người dùng đã thêm `SPEECHIFY_API_KEY` dưới dạng Secret. Đã triển khai lại v29 với environment revision 33, deployment `appgdep_6b0d3e3d9b2c8191a99e018316a21ea9` thành công. Trang quản trị chuyển từ “Chưa cấu hình” sang “Đã có cấu hình”. Không đọc hay ghi giá trị key vào báo cáo/source.

Lần bấm Nghe thử SpeechifyAI đầu tiên trên bản công khai nhận HTTP thành công từ nhà cung cấp nhưng bị bộ kiểm tra WAV từ chối. Vì vậy các kết quả mock ở phần 7 chưa đủ xác nhận dịch vụ thật hoạt động.

Đối chiếu [schema phản hồi chính thức](https://docs.speechify.ai/build/api-reference/v1/audio/speech.md): `output_format` là trường tùy chọn. Code ban đầu lại bắt buộc trường này luôn có. Sửa nhỏ trong `features/production/server/speech.ts`:

Trước:

```ts
if (result.audio_format !== 'wav' || result.output_format !== 'wav_24000'
  || typeof result.audio_data !== 'string' || !result.audio_data) throw new Error('Missing WAV');
```

Sau:

```ts
if (result.audio_format !== 'wav'
  || (result.output_format !== undefined && result.output_format !== 'wav_24000')
  || typeof result.audio_data !== 'string' || !result.audio_data) throw new Error('Missing WAV');
pcm = wavePcm(result.audio_data, label);
```

Luồng mới chỉ bỏ yêu cầu bắt buộc với metadata tùy chọn. Nếu có metadata mà sai hoặc null, vẫn từ chối. WAV thực tế vẫn phải đúng RIFF, PCM mono 16 bit 24 kHz; không đổi tốc độ, không thêm thư viện chuyển đổi hoặc fallback nhà cung cấp. Chưa kết luận metadata thiếu là nguyên nhân duy nhất của lỗi thật cho đến khi thử lại.

Thêm 3 ca hồi quy trong `tests/unit/production-ai.test.ts`: thiếu `output_format` nhưng WAV hợp lệ; `output_format` sai; `output_format` null. Kiểm thử sau sửa: unit 99/99 PASS, TypeScript PASS, build Sites PASS, `git diff --check` PASS. Mẫu thử dùng câu chào cố định, không ghi database/R2 và không sửa chương truyện.

### Nguyên nhân thật và bản sửa WAV streaming

Bản v30 sửa metadata vẫn gặp lỗi ở lần gọi thật. Đã dùng bản v31 chẩn đoán tạm, chỉ ghi thông số định dạng, không key, văn bản hay nội dung audio. Log cho thấy: `audio_format=wav`, `output_format=wav_24000`, file 260.238 byte, RIFF size **4.294.967.295 (0xffffffff)**, format PCM=1, mono=1, 24.000 Hz, 48.000 byte/giây, block align=2, 16 bit. Metadata không phải nguyên nhân của lần lỗi này; dấu độ dài RIFF chưa xác định mới làm bộ đọc cũ từ chối.

Trong `features/production/server/speech.ts`, trước đây độ dài RIFF luôn phải khớp tuyệt đối:

```ts
const end = view.getUint32(4, true) + 8;
if (end !== wave.length) throw invalid();
```

Sau sửa, chỉ nhánh Speechify được phép đọc kiểu header streaming đã quan sát:

```ts
function wavePcm(encoded: string, label: string, allowStreamingSize = false) {
  // ... kiểm tra RIFF/WAVE trước khi đọc header
  const streamingSize = allowStreamingSize && view.getUint32(4, true) === 0xffffffff;
  const end = streamingSize ? wave.length : view.getUint32(4, true) + 8;
  if (end !== wave.length) throw invalid();
  // ... trong vòng đọc chunk
  const size = view.getUint32(offset + 4, true);
  const length = streamingSize && kind === 'data' && size === 0xffffffff ? end - start : size;
  // ... giữ các kiểm tra fmt, chunk boundary và PCM
}
// Chỉ nhánh Speechify:
pcm = wavePcm(result.audio_data, label, true);
```

Đây là trích đoạn; dấu `...` chỉ phần code có sẵn. Luồng hoàn chỉnh: nhận JSON → kiểm tra metadata → đọc WAV theo ranh giới chunk → lấy PCM → dùng bộ tạo WAV có sẵn để xuất file với kích thước chính xác. Không resample, không đổi giọng hoặc chất lượng, không thêm dependency. Bộ đọc Google/Gemini vẫn giữ kiểm tra độ dài cũ. `fmt` và chunk khác không được dùng sentinel; audio rỗng, sai sample rate, stereo, khác 16 bit hoặc thiếu dữ liệu theo độ dài đã khai báo vẫn bị từ chối.

Kiểu sentinel này khớp cách [FFmpeg ghi RIFF](https://github.com/FFmpeg/FFmpeg/blob/master/libavformat/riffenc.c) và [WAV vào output không seek được](https://github.com/FFmpeg/FFmpeg/blob/master/libavformat/wavenc.c). Đây là tương thích với phản hồi thực tế đã quan sát, không phải khẳng định Speechify luôn dùng cùng encoder. Với dữ liệu khai báo độ dài chưa biết, header không thể tự chứng minh số byte dự kiến; vẫn dựa vào HTTP body hoàn tất và kiểm tra PCM/chunk.

Đã bỏ toàn bộ log chẩn đoán tạm khỏi code bản sửa cuối. Agent kiểm thử bổ sung 11 ca sentinel và từ chối định dạng sai: 110/110 tests trong production-ai PASS. Root chạy toàn bộ 24 tệp unit/API: **337/337 PASS**, TypeScript PASS, build Sites PASS, diff check PASS. Không thêm dependency, state hay tầng xử lý. Diff cuối tập trung 1 tệp runtime, 1 tệp test và báo cáo này.

Ngày 01/12/2026 tiếp tục sau khi hạn mức xét duyệt tự động từng chặn bước đóng gói. Agent `speechify_api_contract` đã review độc lập diff runtime/tests so với `3c0183d`, không có phát hiện cần sửa. Đây là review tĩnh; agent không tuyên bố tự chạy lại bộ 337 tests. Root đã xem lại diff cuối. Giới hạn WAV chưa biết độ dài và kiểm tra phát thật vẫn được ghi rõ ở trên.

### Kết quả xuất bản và kiểm tra thật ngày 01/12/2026

- Source nội bộ: `3425ec661554b2a6988b90d6305e399971ad15df`.
- Saved version **32**: `appgprj_6ad9b1fa20a8819194dda408d0643cf7~appgver_3971880aabcc8191bfb65de8ab0f8f98`.
- Deployment `appgdep_6b0dc4e34b1c819187c2c843f66a70ff`: **succeeded**, environment revision **33**, giữ public.
- Mở bản công khai, tải lại trang admin, bấm Nghe thử SpeechifyAI: đã xuất hiện player Thanh Diệp, không còn thông báo WAV lỗi.
- Player đọc được thời lượng **5,42 giây**, `readyState=4`, `error=null`. Bấm Play bằng giao diện; thời gian tăng tới **5,42/5,42 giây**, `ended=true`, không lỗi giải mã.
- Đã xác minh key, lời gọi provider thật, xử lý WAV và phát mẫu thật. Chưa đánh giá bằng tai chất giọng hoặc chạy cả chương dài trong lần này. Không sửa/xuất bản chương truyện để kiểm tra mẫu; không ghi dữ liệu mẫu vào database/R2.
- Báo cáo này được bổ sung kết quả sau triển khai; không tạo thêm version chỉ để cập nhật biên nhận. Không đẩy GitHub.
