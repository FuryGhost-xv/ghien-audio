# Sửa chức năng quên mật khẩu — 25/11/2026

## Kết quả và nguyên nhân

Người dùng báo không khôi phục được mật khẩu trên Site mới. Đã đối chiếu source nội bộ tại commit `09115f82c45db9b36b204e867a0079bfbbe0af6d` với bản công khai 16.

- Cấu hình production revision 28 không có biến mail: `MAIL_PROVIDER`, `MAIL_GATEWAY_URL`, `MAIL_GATEWAY_SECRET`, `PUBLIC_SITE_URL`. Không đọc hoặc đưa giá trị secrets vào báo cáo.
- Log production ghi nhận `POST /api/auth/forgot-password` trả 503, sau đó 429. Giao diện hiện thông báo đã yêu cầu quá nhiều lần.
- Khi thiếu cấu hình, code vẫn ghi bộ đếm giới hạn trước khi trả 503. Vì vậy lỗi triển khai làm người dùng mất lượt yêu cầu dù chưa gửi được email.

Sửa thứ tự kiểm tra, bổ sung gateway Gmail riêng theo lựa chọn của chủ website, sửa mẫu domain và khôi phục bài kiểm thử gateway đang tham chiếu tệp không tồn tại. Việc gửi mail thật còn phụ thuộc hoàn tất cấp quyền Google và cấu hình production; các test giả lập không chứng minh email đã tới hộp thư.

## Tệp và code thay đổi

### `features/accounts/server/password-reset.ts`

Trước:

```ts
const parsed=addressSchema.safeParse(raw);if(!parsed.success)throw new AuthError(parsed.error.issues[0]?.message||'Email không hợp lệ.');
await enforceLimits(db,[bucket('request-ip',request.headers.get('cf-connecting-ip')||'unknown',900000,10),bucket('request-email',parsed.data.email,3600000,3),bucket('request-email-minute',parsed.data.email,60000,1)]);
if(!config)throw new AuthError('Chức năng gửi email khôi phục đang được thiết lập. Vui lòng thử lại sau.',503);
```

Sau:

```ts
const parsed=addressSchema.safeParse(raw);if(!parsed.success)throw new AuthError(parsed.error.issues[0]?.message||'Email không hợp lệ.');
if(!config)throw new AuthError('Chức năng gửi email khôi phục đang được thiết lập. Vui lòng thử lại sau.',503);
await enforceLimits(db,[bucket('request-ip',request.headers.get('cf-connecting-ip')||'unknown',900000,10),bucket('request-email',parsed.data.email,3600000,3),bucket('request-email-minute',parsed.data.email,60000,1)]);
```

Chỉ di chuyển một dòng. Email vẫn được kiểm tra định dạng trước. Nếu thiếu cấu hình thì trả 503 trước khi truy cập database; khi có cấu hình, các giới hạn IP/email vẫn áp dụng như cũ. Không thêm trạng thái giao diện hoặc bảng dữ liệu để xử lý lỗi cấu hình.

### `tests/integration/password-reset.test.ts`

Thêm tình huống tái hiện lỗi thực tế trên SQLite trong bộ test hiện có:

```ts
it('does not spend request limits while email delivery is unconfigured',async()=>{
  const input={email:'a@example.invalid'},req=request('auth/forgot-password');
  for(let i=0;i<4;i++)await expect(preparePasswordReset(store.db,req,input,null)).rejects.toMatchObject({status:503});
  expect(store.sql.prepare("SELECT COUNT(*) n FROM auth_state WHERE kind='LIMIT'").get()?.n).toBe(0);
  await expect(preparePasswordReset(store.db,req,input,config)).resolves.toBe(input.email);
  await expect(preparePasswordReset(store.db,req,input,config)).rejects.toMatchObject({status:429});
});
```

Test thất bại trên code cũ vì lần thử thứ hai nhận 429 thay vì 503. Sau bản sửa, thiếu cấu hình không tạo bộ đếm; cấu hình xong có thể yêu cầu bình thường, và gửi lặp vẫn bị giới hạn. Dữ liệu test chỉ tồn tại trong SQLite memory.

### `integrations/apps-script/Code.gs` và `appsscript.json`

Trước: checkout mới không có hai tệp này; script kiểm thử gateway bị hỏng vì không tìm thấy `Code.gs`. Không tái sử dụng gateway hay secrets của Site cũ.

Sau: thêm mã nguồn gateway riêng tương thích với transport HMAC đã có trong `features/accounts/server/reset-mail.ts`. Origin bắt buộc cấu hình rõ trong Script Properties:

```js
const secret = properties.getProperty('GHIEN_MAIL_SECRET') || '';
const origin = properties.getProperty('GHIEN_SITE_ORIGIN') || '';
const now = Date.now();
if (!/^[a-f0-9]{64}$/.test(secret) || !validOrigin_(origin)) return json_({ok: false});
if (!Number.isSafeInteger(input.timestamp) || Math.abs(Math.floor(now / 1000) - input.timestamp) > 120) return json_({ok: false});
```

Gateway kiểm tra người nhận đơn, link đúng origin và token 64 hex; xác minh chữ ký trên cùng dữ liệu Worker đã ký:

```js
const signed = JSON.stringify([input.timestamp, input.nonce, input.email, input.link]);
const expected = hex_(Utilities.computeHmacSha256Signature(signed, secret, Utilities.Charset.UTF_8));
if (!equal_(expected, input.signature)) return json_({ok: false});
```

Sau đó lấy script lock, loại nonce hết hạn, chặn nonce đã dùng, kiểm tra quota rồi ghi nonce trước khi gửi. Trạng thái gateway chứa nonce và bộ đếm, không chứa email hoặc reset token. Tối đa 20 email/giờ, 80 email/24 giờ, đồng thời giữ tối thiểu 10 lượt quota Google chưa dùng. Không tự retry gửi mail để tránh gửi trùng khi request bị timeout.

Manifest chỉ xin quyền:

```json
"oauthScopes": ["https://www.googleapis.com/auth/script.send_mail"]
```

`MailApp` chỉ gửi mail, không đọc hộp thư. `initializeGateway` tạo secret mới, không ghi secret vào source/log, không gửi mail thử và không đổi secret đã có. `doGet` chỉ trả trạng thái cấu hình. `{ready:true}` chưa xác nhận chữ ký hai bên khớp hoặc thư đã giao thành công.

### `.env.example`, `docs/GMAIL_PASSWORD_RECOVERY.md`, `scripts/test-gmail-gateway.mjs`

- `.env.example`: đổi `PUBLIC_SITE_URL` từ domain cũ của Site mới sang domain công khai hiện tại `https://ghien-audio-moi.merindatyolariwin48b.chatgpt.site`. Đây là mẫu, không tự cập nhật production.
- Hướng dẫn cấu hình ghi rõ Script Properties, manifest, quyền Web app và bốn biến môi trường Sites. Secret phải chuyển trực tiếp giữa hai nơi, không lưu vào Git hoặc chat.
- Script kiểm thử gateway dùng Node built-ins và VM, không cần bundle bằng esbuild hoặc ghi tệp output. Kiểm tra code gateway thật với các dịch vụ Google giả lập. Test transport Worker vẫn nằm trong Vitest và `scripts/test-mail-workerd.mjs`.

## Luồng xử lý

1. Người dùng nhập email và bấm gửi link ở `/forgot-password`.
2. Server kiểm tra cùng origin, định dạng email và cấu hình mail. Thiếu cấu hình trả 503, chưa ghi bộ đếm.
3. Khi cấu hình hợp lệ, kiểm tra giới hạn theo IP/email. API trả thông báo chung cho email có và không có tài khoản, tránh lộ tài khoản tồn tại.
4. `after()` chạy gửi mail nền qua `waitUntil` của runtime Vinext. Không thay cơ chế nền khi chưa có bằng chứng lỗi ở đó.
5. Với tài khoản tồn tại, server lưu hash token với hạn 30 phút vào `auth_state`, tạo link có token trong fragment, ký request và gửi Apps Script.
6. Gateway xác minh HMAC, origin, thời gian, nonce, quota rồi gửi mail qua Google. Không mở quyền đọc Gmail.
7. Người dùng tự mở email, nhập và xác nhận mật khẩu mới. Server tiêu thụ token một lần, hủy token cùng tài khoản và thu hồi các phiên cũ trong transaction. Giữ nguyên email và quyền ADMIN.

## Thay đổi hệ thống và review

- Không thêm package, bảng, migration hoặc dữ liệu người dùng. Giữ bảng `auth_state` đang có.
- Không thay mật khẩu hoặc quyền quản trị của người dùng, không xóa dữ liệu production, không nhập dữ liệu/secrets từ prototype.
- Gateway là một Apps Script riêng trong tài khoản Google của chủ website. Chưa cấp quyền hoặc xuất bản endpoint thay chủ tài khoản khi chưa hoàn tất bước xác nhận.
- Không sửa token, giao diện, thuật toán hash mật khẩu, thời hạn token, chống dò email hay cơ chế background một cách suy đoán.
- Root đã review diff. Một agent khác review độc lập code gateway, thứ tự kiểm tra cấu hình, giao thức HMAC, manifest và các test: không có phát hiện cần sửa. Agent chạy lại bài test gateway và `git diff --check`, đều PASS.

## Kiểm thử

| Lệnh | Kết quả |
|---|---|
| Test hồi quy trước khi sửa | FAIL đúng lỗi 429 thay vì 503 |
| `npm test -- tests/integration/password-reset.test.ts tests/unit/mail-config.test.ts` | PASS: 2 tệp, 34 test |
| `node scripts/test-gmail-gateway.mjs` | PASS: setup, HMAC, dữ liệu sửa đổi, replay, timestamp, origin/link, lock, quota, lỗi gửi; không mail thật |
| `npm run check` | PASS: typecheck, lint, 22 tệp/227 test, coverage, secrets scan và build |
| Coverage toàn bộ | Statements 90.59%, branches 84.17%, functions 94.37%, lines 95.20% |
| `node scripts/test-mail-workerd.mjs` | PASS với runtime Workerd thực, outbound giả lập; chữ ký POST, GET Google redirect, chặn redirect tiếp |
| Lần đầu Workerd trong sandbox | Bị EACCES kết nối localhost; chạy lại với quyền thực thi phù hợp và PASS |
| Helper Sites `build-site.mjs` | PASS, tạo bản build theo workflow hosting Sites |

Build có cảnh báo phân loại route tĩnh của Vinext và thời gian plugin; không có lỗi build. Không lấy số test hoặc build thành công để khẳng định đã giao thư thật.

## Triển khai và giới hạn hiện tại

- Source mở bằng helper Sites, khớp Site ID và commit 09115f8 trước khi sửa.
- Đã tạo dự án Apps Script riêng, lưu mã gateway/manifest và đặt origin đúng Site. Chủ tài khoản tự hoàn tất cảnh báo/ủy quyền Google; UI xác nhận `initializeGateway` chạy thành công.
- Chủ tài khoản xác nhận triển khai Web app trước thao tác. Google xác nhận deployment phiên bản 1 thành công ngày 25/11/2026. Script chỉ xin `script.send_mail`; endpoint mở cho server gọi nhưng mọi lệnh gửi mail vẫn phải có HMAC hợp lệ.
- Đã chuyển secret giữa hai hệ thống qua bộ nhớ và kênh mã hóa tạm thời; không ghi vào source, tệp, log hoặc báo cáo. Sites xác nhận environment revision 29 có đủ bốn biến mail; các biến khác được giữ nguyên. Cần deploy để runtime nhận revision mới.
- Chưa xác nhận gửi email thật, chưa thay mật khẩu tài khoản thật.
- Chưa commit/push nội bộ Sites hoặc cập nhật GitHub ở thời điểm lập báo cáo. Trạng thái publication sẽ cập nhật sau bước cấu hình/triển khai.
- Mã và report được giữ tại checkout làm việc `ghien-audio-ponytail-20261119` trong workspace. Tại thời điểm đóng gói báo cáo, bản công khai còn là 16; bước tiếp theo là phát hành source mới kèm revision 29 và kiểm tra gửi mail thật. Kết quả native deployment/thao tác production cần đối chiếu với biên nhận phát hành cuối cùng.
- Lưu lượng Gmail có giới hạn của Google; phù hợp Site nhỏ. Thư vẫn có thể vào Spam hoặc gặp quota. Xem [MailApp](https://developers.google.com/apps-script/reference/mail/mail-app), [hạn mức Apps Script](https://developers.google.com/apps-script/guides/services/quotas) và [Web apps](https://developers.google.com/apps-script/guides/web).
