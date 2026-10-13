# Database Ghiền Audio sau thu gọn — 13/10/2026

Website chạy trên Cloudflare D1/SQLite và R2. D1 có **10 bảng nghiệp vụ**, giảm từ 13; binary audio và ảnh vẫn ở R2. Không đổi database PostgreSQL của hệ thống dịch/lồng tiếng local.

| Bảng | Vai trò |
| --- | --- |
| users | Tài khoản, hồ sơ, quyền và mật khẩu hash |
| auth_state | SESSION, RESET và LIMIT, khóa ghép theo mục đích và key |
| novels | Truyện, metadata, ẩn/hiện và chỉnh sửa admin |
| chapters | Chương audio, trạng thái, key R2, nguồn quản lý và revision |
| listening_completions | Người nghe, chương đã hoàn tất và thời điểm hoàn tất |
| collections | Danh sách cá nhân |
| reader_items | Theo dõi, yêu thích và thành viên danh sách |
| comments | Bình luận, trả lời, trạng thái gỡ |
| site_settings | Cấu hình và marker chuyển dữ liệu |
| admin_audit | Nhật ký quản trị |

## Tiến độ nghe

Vị trí đang nghe chỉ lưu localStorage, tách theo tài khoản trên từng trình duyệt. Player giữ khóa dữ liệu hiện có để tiếp tục từ vị trí đã lưu trên thiết bị. Không đồng bộ vị trí với máy khác. Xóa dữ liệu trình duyệt làm mất vị trí đang nghe.

Khi audio phát sinh sự kiện `ended`, player gửi `POST /api/listening/completed` với `{novelId, chapterId, completedAt}`. Mỗi listener/chương chỉ có một bản ghi; nghe lại cập nhật thời điểm gần nhất. Xếp hạng và listeningCount đếm listener có chương xuất bản đã hoàn tất. Chương nháp/ẩn hoặc không có audio không được ghi nhận. Đây là thống kê sử dụng; server không chứng minh người dùng đã nghe thật và không nên dùng chỉ số này cho thanh toán.

Mất mạng: giữ hàng đợi tối đa 100 chương hoàn tất trên thiết bị, gửi lại khi online/focus. Hàng đợi không chứa vị trí nghe. Endpoint progress cũ từ chối ghi với 410; GET trả danh sách trống và storage=device. Lịch sử tiếp tục nghe lấy từ thiết bị; thư viện và tài khoản vẫn đồng bộ trên cloud.

## Hai bước chuyển dữ liệu

1. Migration 0009 chỉ tạo auth_state, reader_items và listening_completions. Bản Sites **85** (602dffd51189dfb0bbc7df3aee2ff715f39ca85e) sao chép dữ liệu bằng ứng dụng theo lô, giữ nguyên token hash và mục đích, membership/thư viện, danh sách trống và ẩn. Chỉ progress đã hoàn tất chuyển sang listening_completions. Marker `compact_database_v1` được ghi sau khi nguồn đã sao chép đủ. Production đã xác nhận marker, phiên quản trị còn hiệu lực, đủ 28 truyện (25 hiện, 3 ẩn) và 5 ưu tiên trang chủ.
2. Migration 0010 bỏ auth_attempts, collection_items, library, password_reset_tokens, progress và user_sessions. Tiến độ cloud nghe dở được bỏ theo yêu cầu. Các bản ghi tài khoản, hồ sơ, truyện/chương, bình luận/trả lời, cấu hình và nhật ký không bị xóa.

Migrations đã áp dụng không sửa lại. Cài mới áp dụng 0000–0010 có 10 bảng ngay; marker tự khởi tạo nếu không còn bảng cũ. Trên database đang chạy, **phải triển khai bản copy và xác nhận ready trước khi áp dụng 0010**. Không triển khai lại backend <=84 sau 0010. Nếu muốn hoàn tác giao diện, tạo commit mới giữ API/schema compact; bản 85 dùng compact API và chạy được sau retirement.

## Ràng buộc và kiểm thử

auth_state luôn lọc kind khi đọc/ghi/xóa; SESSION/RESET lưu hash, không lưu token gốc. reader_items có unique index theo library item và collection item để chống trùng. FK giữ cascade như trước, quyền chủ danh sách kiểm tra tại API. Các CHECK và partial index nằm trong schema SQL, không chỉ ở giao diện.

`scripts/test-compact-database.mjs` kiểm chứng chuyển dữ liệu thật trong SQLite: tài khoản/hash/quyền/hồ sơ, chương, bình luận và trả lời còn nguyên; phiên/reset/limit cùng key không lẫn; theo dõi/yêu thích/danh sách trống và truyện ẩn được giữ; vị trí dở không chuyển; token đã thu hồi không phục hồi; hoàn tất idempotent; chạy chính migration 0010 rồi xác nhận 10 bảng và FK/cascade.

TypeScript, lint, 115 kiểm thử Vitest, coverage, kiểm thử chuyển dữ liệu, quét secret và build đều đã qua. Các kiểm thử HTTP local gồm đăng nhập, thư viện/danh sách, cộng đồng, khôi phục mật khẩu và quản trị chương cloud. Browser kiểm thử audio thật: pause ở khoảng 17 giây không tăng cloud; reload tiếp tục từ vị trí đó; khi ended mới thêm một completion. Không gửi email hoặc audio kiểm thử lên production.

Các tài liệu SRS/SDD trước đợt này mô tả baseline bản 84; tài liệu này thay thế phần storage/progress cũ. `db/schema.ts` và 0000–0010 là nguồn cấu trúc hiện tại. Bộ schema xuất riêng giữ đầy đủ CHECK/FK/index, không chứa hàng dữ liệu production hoặc secret.
