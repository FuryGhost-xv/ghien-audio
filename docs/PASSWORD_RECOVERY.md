# Email khôi phục Ghiền Audio

Đăng ký người nghe không yêu cầu xác minh email. Khôi phục mật khẩu yêu cầu truy cập hộp thư đã đăng ký.

## Phương án miễn phí khi chưa có tên miền

Dùng Google Apps Script MailApp gửi từ Gmail của chủ dự án. Google công bố hạn mức tài khoản cá nhân 100 người nhận/ngày; hạn mức có thể thay đổi. Ứng dụng giới hạn 80 email/24 giờ và 20 email/giờ, cùng giới hạn theo IP/email. Phương án này phù hợp giai đoạn thử nghiệm.

Mã nguồn: `integrations/apps-script/Code.gs` và `appsscript.json` trong repository Site. Chỉ yêu cầu OAuth `script.send_mail`, không đọc Gmail. Tập lệnh chạy trên Google, không phụ thuộc máy cá nhân.

1. Tạo dự án Apps Script riêng và lưu hai tệp trên. Không chia sẻ quyền chỉnh sửa dự án cho người không được tin cậy.
2. Chủ Gmail tự chạy `initializeGateway` và cấp quyền gửi thư. Hàm tạo khóa riêng trong Script Properties, không in khóa ra nhật ký và không gửi email.
3. Triển khai **Ứng dụng web**, thực thi dưới tài khoản chủ dự án. Truy cập **Bất kỳ ai** để máy chủ Ghiền Audio gọi được. Chủ tài khoản phải đồng ý cấp quyền gửi và mở endpoint. Endpoint chỉ nhận yêu cầu có chữ ký HMAC hợp lệ.
4. Lấy URL `/macros/s/.../exec` từ kết quả triển khai. Giữ `GHIEN_MAIL_SECRET` trong Script Properties riêng tư. Không gửi khóa qua chat, đưa lên GitHub, mã trình duyệt hoặc URL.
5. Cấu hình máy chủ Sites: `MAIL_PROVIDER=apps-script`, `MAIL_GATEWAY_URL` là URL thực tế, `MAIL_GATEWAY_SECRET` là khóa được đánh dấu secret, `PUBLIC_SITE_URL` là origin HTTPS của website. Triển khai lại phiên bản đã lưu để áp dụng.
6. Sau khi chủ tài khoản cho phép gửi thử, yêu cầu link khôi phục tới email thuộc quyền sở hữu của mình. Kiểm tra inbox/spam. Chủ tài khoản tự nhập mật khẩu mới nếu kiểm thử toàn bộ luồng.

## Bảo vệ và vận hành

- HMAC ràng buộc email, link, thời gian và nonce; chặn sửa nội dung, gửi lại và yêu cầu quá 120 giây.
- Chỉ gửi link `/reset-password#token=...` thuộc website đã cấu hình, tiêu đề/nội dung cố định, một người nhận. Không có file hoặc Bcc.
- Link hết hạn sau 30 phút, dùng một lần; D1 chỉ lưu hash token. Đổi mật khẩu thu hồi mọi phiên đăng nhập và link khôi phục cũ.
- Thiếu cấu hình: giao diện báo đang thiết lập. Chưa cấp quyền Google hoặc chưa triển khai endpoint: gửi thật chưa hoạt động.
- Phản hồi tiếp nhận giống nhau cho email tồn tại/không tồn tại, không bảo đảm thư vào inbox. Gửi lỗi hủy token mới; không ghi email, link hoặc khóa vào nhật ký ứng dụng.
- Google có thể thay đổi hạn mức hoặc thu hồi quyền. Gmail cá nhân có thể vào spam. Khi có tên miền và nhiều người dùng, chuyển sang nhà cung cấp mail với SPF/DKIM.

Adapter SMTP2GO vẫn có thể dùng về sau, nhưng SMTP2GO không cho đăng ký bằng Gmail/free-domain email. Khuyến nghị trước đây đã được sửa.

Tài liệu: [Hạn mức Google](https://developers.google.com/apps-script/guides/services/quotas), [MailApp](https://developers.google.com/apps-script/reference/mail/mail-app), [Web App](https://developers.google.com/apps-script/guides/web), [Hạn chế SMTP2GO](https://support.smtp2go.com/hc/en-gb/articles/12922807451289-Migrating-to-SMTP2GO-FAQ).

## Trạng thái

Ngày 10/10/2026: Google đã cấp quyền script.send_mail, endpoint Web App đã triển khai và Sites đã cấu hình secret (environment revision 3). Chủ tài khoản xác nhận nhận được email thử đầu tiên. Lần thử này gặp lỗi xác nhận phản hồi trên Workerd và token đã bị hủy; không dùng link trong thư cũ.

Bản sửa dùng redirect manual và kiểm tra phản hồi thay cho redirect error. Đã kiểm thử trong Workerd thật với outbound giả, cùng kiểm thử HMAC/giới hạn/khôi phục. Đã kiểm thử lại trên website public: máy chủ không còn lỗi gửi thư, D1 giữ token hợp lệ trong 30 phút và chủ tài khoản xác nhận nhận được email mới. Không tự đổi mật khẩu tài khoản quản trị trong kiểm thử.

Mã nguồn và hướng dẫn được lưu trên GitHub. Secret chỉ nằm trong Script Properties và môi trường Sites, không đưa lên GitHub. Các thao tác đổi mật khẩu thử do chủ tài khoản tự thực hiện; chưa đổi mật khẩu thật trong quá trình kết nối.


Kết nối vận hành độc lập với máy local. Nếu đổi tên miền, cập nhật `PUBLIC_SITE_URL` trong Sites và `GHIEN_SITE_ORIGIN` trong Script Properties, sau đó triển khai lại Sites. Không dùng link của thư thử đầu tiên; chỉ dùng thư mới nhất.
