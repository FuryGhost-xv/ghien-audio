# Gửi email khôi phục bằng Gmail và Apps Script

Website gửi yêu cầu có chữ ký tới một Apps Script riêng. Script chỉ gửi email đặt lại mật khẩu; không đọc hộp thư Gmail. Nó chạy trên Google, không phụ thuộc máy tính đang bật.

## 1. Tạo script

1. Mở Apps Script bằng tài khoản Gmail sẽ gửi email và tạo dự án mới.
2. Chép `integrations/apps-script/Code.gs` vào tệp `Code.gs`.
3. Trong Project Settings, bật hiển thị `appsscript.json`. Chép nội dung `integrations/apps-script/appsscript.json` vào manifest.
4. Trong Script Properties, thêm:

| Tên | Giá trị |
|---|---|
| `GHIEN_SITE_ORIGIN` | `https://ghien-audio-moi.merindatyolariwin48b.chatgpt.site` |

Giá trị origin phải khớp website công khai và không có dấu `/` cuối. Script không tự dùng domain cũ. Nếu đổi domain sau này, cập nhật thuộc tính này cùng `PUBLIC_SITE_URL` của website.

5. Chạy `initializeGateway` một lần. Google yêu cầu chủ Gmail cấp quyền gửi email; bước này không gửi email thử.
6. Sau khi chạy thành công, Script Properties có thêm `GHIEN_MAIL_SECRET`. Đây là bí mật gồm 64 ký tự hex. Chuyển nó trực tiếp sang trường Secret của Sites; không dán vào chat, tài liệu hay Git.

## 2. Triển khai Web app

Tạo deployment loại Web app, chạy dưới tài khoản chủ script (Execute as: Me), quyền truy cập Anyone. Website gọi gateway từ server nên gateway cần nhận được yêu cầu không kèm đăng nhập Google. Mọi yêu cầu gửi mail vẫn phải có chữ ký HMAC hợp lệ.

Sao chép URL kết thúc bằng `/exec`, dạng:

```text
https://script.google.com/macros/s/<deployment-id>/exec
```

Nếu tổ chức không cho phép Web app truy cập Anyone, cấu hình này chưa dùng được; không bỏ kiểm tra chữ ký hoặc nới quyền hộp thư để xử lý.

## 3. Cấu hình Sites

| Tên biến | Giá trị | Secret |
|---|---|---|
| `MAIL_PROVIDER` | `apps-script` | Không |
| `MAIL_GATEWAY_URL` | URL Web app `/exec` vừa tạo | Không |
| `MAIL_GATEWAY_SECRET` | Giá trị `GHIEN_MAIL_SECRET` từ Script Properties | Có |
| `PUBLIC_SITE_URL` | `https://ghien-audio-moi.merindatyolariwin48b.chatgpt.site` | Không |

Xuất bản lại website sau khi lưu biến để bản đang chạy nhận cấu hình mới. Không cần `SMTP2GO_API_KEY` hay `MAIL_FROM` khi dùng provider này. Tên các biến phải đúng như bảng.

Mở URL `/exec` chỉ đọc trạng thái, không gửi email. `{ "ready": true }` xác nhận script có origin và secret hợp lệ; nó chưa chứng minh website đang dùng đúng secret hoặc email đã gửi được.

## 4. Kiểm tra

Kiểm tra local trước, không gửi mail thật:

```text
node scripts/test-gmail-gateway.mjs
npm test -- tests/unit/mail-config.test.ts tests/integration/password-reset.test.ts
```

Sau khi triển khai, chủ tài khoản yêu cầu khôi phục tại `/forgot-password`, kiểm tra Inbox và Spam, rồi mở link từ email. Link giữ token trong fragment `#token=...`, hết hạn sau 30 phút và chỉ dùng một lần. Đổi mật khẩu không đổi quyền ADMIN; các phiên đăng nhập cũ của tài khoản đó bị thu hồi.

## Giới hạn và lỗi cấu hình

- Script giới hạn 20 email mỗi giờ, 80 email mỗi 24 giờ và giữ tối thiểu 10 lượt quota MailApp chưa sử dụng. Hạn mức Google thực tế của tài khoản vẫn áp dụng. Đây là phương án cho lưu lượng nhỏ, không phải dịch vụ email giao dịch có cam kết giao thư.
- Mỗi yêu cầu có timestamp tối đa lệch 120 giây và nonce riêng. Script chặn phát lại; trạng thái chỉ chứa nonce và bộ đếm, không chứa địa chỉ người nhận hoặc reset token.
- Nếu thiếu cấu hình mail, website trả lỗi 503. Nếu bị giới hạn yêu cầu, trả 429. Không cố gửi lặp liên tục.
- Nếu đã nhận thông báo chung nhưng không thấy mail: kiểm tra bản Web app đã deploy mới nhất, quyền Anyone, hai giá trị origin khớp nhau, secret hai phía khớp nhau và quota Gmail. Không gửi secret hoặc reset link vào log để chẩn đoán.
- Một lần gọi Google quá thời gian vẫn có thể đã gửi email. Không tự retry yêu cầu gửi mail trong code; dùng luồng yêu cầu link mới sau khoảng chờ. Các guard chống replay và cleanup token của website vẫn giữ nguyên.

Hướng dẫn Google: [Web apps](https://developers.google.com/apps-script/guides/web), [Script Properties](https://developers.google.com/apps-script/guides/properties), [MailApp](https://developers.google.com/apps-script/reference/mail/mail-app).
