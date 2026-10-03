# Ghiền Audio trên máy Windows và Sites

## Bản đã cài

- Mã nguồn ứng dụng: `C:\Users\phuc\source\ghien-audio`.
- Mã nguồn Sites: `C:\Users\phuc\source\ghien-audio-site` (source repository do Sites quản lý).
- Website: https://ghien-audio.daithien-long-tanlon.chatgpt.site
- Quyền truy cập: công khai theo yêu cầu người dùng; đã đồng bộ truyện mẫu **Ngọn đèn bên bến sông**, 1 chương audio thật.
- Studio local: http://127.0.0.1:3000/admin/login
- Tài khoản quản trị: `.local/admin-access.txt`, chỉ lưu trên máy, không đưa lên Git.
- PostgreSQL ứng dụng: cổng 5434; cổng 5433 dành cho môi trường kiểm thử cũ.
- Ollama 0.34.2: `ghien-qwen`, nền `qwen2.5:7b`, context 8192, cổng 11434.
- VieNeu-TTS 3.8.3: commit `85344322b7258b4e25479b692e8e3396baf9db34`, ONNX CPU fp32, model v3 Turbo, giọng Mai Anh, cổng 8000.

## Khởi động sau khi bật máy

Mở PowerShell, chạy:

```powershell
cd C:\Users\phuc\source\ghien-audio
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/start-local.ps1
```

Script khởi động dịch vụ trong nền, chờ các cổng phụ thuộc và bỏ qua tiến trình đã chạy. Nó không thay đổi execution policy toàn máy. Nhật ký nằm ở `.local/logs`. Web dùng production build; sau khi sửa mã nguồn, chạy `npm run build` rồi khởi động lại đúng tiến trình web. Không dừng mọi tiến trình Node trên máy.

## Đưa truyện đã duyệt lên Sites

Studio, nguồn văn bản và model ở máy local. Sites giữ metadata đã xuất bản trong D1, audio trong R2, lịch sử nghe/theo dõi theo cookie người nghe. Bản đã đồng bộ vẫn phục vụ khi máy local tắt. Cookie không phải tài khoản đăng nhập đồng bộ giữa thiết bị.

`.env` local đã chứa `SITES_URL` và khóa đồng bộ `SITES_PUBLISH_TOKEN`; Sites giữ cùng khóa trong secret `PUBLISH_TOKEN`. Không gửi khóa qua chat hoặc commit lên Git. Với Site riêng tư, lớp đăng nhập Sites chặn CLI chưa đăng nhập; chỉ chạy đồng bộ trực tiếp khi quyền truy cập cho phép. Không tự đổi audience để né lớp đăng nhập.

Sau khi duyệt text, tạo audio, duyệt audio và publish trong Studio:

```powershell
npm run site:publish -- <novel-uuid>
```

Chỉ metadata công khai và MP3 của chương đã publish được gửi đi. Bản đầu giới hạn 80 chương/truyện và 50 MB/file. Không tự động đồng bộ sau mỗi thao tác Studio.

Gỡ truyện khỏi Sites:

```powershell
npm run site:publish -- <novel-uuid> --unpublish
```

Lệnh gỡ chặn truy cập mới và xóa metadata, không xóa object R2; cache audio có thể tồn tại 60 giây. Gỡ ở Studio local chưa tự gỡ trên Sites, cần chạy lệnh này.

## Thay domain và vận hành

Khi có domain, cấu hình domain trong Sites rồi thay `SITES_URL` local bằng URL đã xác nhận. Giao diện và đường dẫn audio dùng URL tương đối. Nếu đổi nhà cung cấp hosting/database/storage, cần chuyển D1/R2 và kiểm thử adapter; đó là một lần migration riêng.

Chưa cấu hình tự khởi động cùng Windows, sao lưu tự động hoặc giám sát định kỳ. Sao lưu cả PostgreSQL, `storage/`, cấu hình bí mật và dữ liệu D1/R2 trước khi nâng cấp. Giới hạn sử dụng phụ thuộc gói Sites; chưa cam kết miễn phí không giới hạn.
