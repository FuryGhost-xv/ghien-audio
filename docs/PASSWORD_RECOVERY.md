# Bật email quên mật khẩu cho Ghiền Audio

Website: https://ghien-audio.daithien-long-tanlon.chatgpt.site

Hiện đã có giao diện quên mật khẩu và đặt mật khẩu mới. Gửi email thật chưa bật vì chưa có tài khoản dịch vụ gửi mail. Đăng ký người dùng trên Ghiền Audio vẫn không yêu cầu xác minh email.

## Phương án miễn phí: SMTP2GO

1. Tự đăng ký tài khoản Free tại https://www.smtp2go.com/pricing/ và hoàn thành xác nhận tài khoản dịch vụ.
2. Trong SMTP2GO, mở **Sending → Verified Senders → Single Sender Emails**, thêm một địa chỉ email bạn sở hữu và mở email xác nhận. Đây là xác nhận địa chỉ gửi của quản trị viên, không phải xác nhận tài khoản người nghe. Chưa có tên miền vẫn có thể dùng cách này; việc duyệt tài khoản do SMTP2GO quyết định.
3. Mở **Sending → API Keys**, tạo key riêng cho Ghiền Audio, chỉ cấp quyền gửi email `/email/send`. Tắt Open Tracking, Click Tracking và Sandbox Mode cho key này.
4. Không gửi API key hoặc mật khẩu qua chat. Lưu trên máy vào tệp **C:\Users\phuc\source\ghien-audio-site\.env.mail.local** với nội dung sau, thay phần minh họa bằng giá trị thật:

```dotenv
SMTP2GO_API_KEY=api_THAY_BANG_KEY_CUA_BAN
MAIL_FROM=email_da_xac_nhan_cua_ban@example.com
PUBLIC_SITE_URL=https://ghien-audio.daithien-long-tanlon.chatgpt.site
```

5. Báo “đã cấu hình file mail” để mình chuyển các giá trị sang môi trường bí mật của Sites và triển khai lại. API key được đặt `is_secret=true`, không đưa vào GitHub, mã trình duyệt hay bản xuất bản. Tệp `.env.mail.local` được Git bỏ qua.
6. Sau khi kết nối, kiểm thử bằng một tài khoản thử do bạn sở hữu: yêu cầu link, kiểm tra inbox/spam, đổi mật khẩu, thử đăng nhập mới và kiểm tra link không thể dùng lần hai. Hiện phần gửi thật chưa được kiểm thử.

## Giới hạn và vận hành

- Gói Free: 1.000 email/tháng, 200 email/ngày. Khi chưa xác nhận tên miền gửi, hạn mức 25 email/giờ. Ứng dụng đặt mức thấp hơn: 950/tháng, 180/ngày, 20/giờ; giới hạn thêm theo IP/email để hạn chế spam. Hạn mức nhà cung cấp vẫn là giới hạn quyết định.
- Link khôi phục hết hạn sau 30 phút và chỉ dùng một lần. Chỉ lưu hash của mã trong D1. Khi đổi mật khẩu thành công, mọi phiên đăng nhập và link khôi phục cũ của tài khoản đều hết hiệu lực.
- Chưa cấu hình mail: trang báo “Chức năng gửi email khôi phục đang được thiết lập”, không báo đã gửi.
- Đã cấu hình mail: trả lời giống nhau cho email tồn tại và không tồn tại để không tiết lộ tài khoản. Email được xử lý nền; thông báo này không bảo đảm thư đã vào inbox. Khi lỗi gửi, mã mới bị hủy và server ghi mã lỗi chung, không ghi email, link hoặc API key.
- Nếu đăng ký sai email hoặc không truy cập được hộp thư thì không thể khôi phục qua email. Không đặt lại mật khẩu chỉ bằng tên/email vì như vậy người khác có thể chiếm tài khoản.
- Khi có tên miền riêng, xác nhận Sender Domain và cấu hình SPF/DKIM trong SMTP2GO. Cập nhật `MAIL_FROM` và `PUBLIC_SITE_URL` trong Sites rồi triển khai lại; không sửa mã chức năng.

Tài liệu chính thức: [Gói miễn phí](https://support.smtp2go.com/hc/en-gb/articles/223087947-Free-Plan), [Giới hạn gửi](https://developers.smtp2go.com/docs/rate-limiting), [API và xác nhận địa chỉ gửi](https://developers.smtp2go.com/docs/getting-started).
