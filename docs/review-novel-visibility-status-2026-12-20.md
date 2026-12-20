# Đổi cột hiển thị của truyện thành `status`

Trong bảng `novels` của D1 `ghien-audio-db`, cột `status` lưu `1` khi truyện công khai và `0` khi truyện ẩn. Trường `data.status` là tình trạng nội dung, ví dụ `ONGOING` hoặc `COMPLETED`. Trang quản trị dùng `visible` dạng đúng hoặc sai cho công tắc hiển thị.

## Mã đã sửa

[Migration 0021](../drizzle/0021_rename_novel_visibility_status.sql)

```sql
ALTER TABLE novels RENAME COLUMN visible TO status;
```

[Định nghĩa bảng novels](../db/schema.ts#L3)

```diff
- visible:integer('visible').notNull().default(1)
+ status:integer('status').notNull().default(1)
```

[Cách danh mục đọc các truyện đang hiện](../features/catalog/server/read-model.ts#L10)

```diff
- SELECT COUNT(*) AS total FROM novels WHERE visible=1
+ SELECT COUNT(*) AS total FROM novels WHERE status=1
```

[Truy vấn của trang quản trị](../features/admin/server/admin.ts#L59)

```sql
SELECT data,status AS visible,revision FROM novels WHERE id=?
```

Server ghi giá trị công tắc vào `novels.status`. Khi đọc cho trang quản trị, bí danh `visible` làm rõ đây là giá trị hiển thị, trong khi `status` trong JSON truyện vẫn thể hiện tình trạng nội dung. Việc lọc công khai dùng cột mới trong danh mục, chi tiết truyện, kiểm tra quyền mở ảnh và audio, bình luận, báo lỗi, thư viện và ghi lượt nghe.

Phần bổ sung truyện mẫu dùng mặc định `1` của database khi thêm truyện. Fixture của các phiên bản cũ tiếp tục chạy trên schema tương ứng. Giải pháp dùng một câu lệnh đổi tên cột để giữ nguyên bản ghi và không cần tạo thêm một cột dữ liệu. [Tài liệu SQLite về ALTER TABLE RENAME COLUMN](https://www.sqlite.org/lang_altertable.html#altertabrenamecol)

## Kiểm tra

- Mô phỏng migration trên SQLite với một truyện hiện, một truyện ẩn và một truyện trong thùng rác. Giá trị hiển thị, tên được sinh từ JSON và tình trạng nội dung đều khớp trước và sau.
- TypeScript và build đều đạt. `npm test` đạt **420/420**. Playwright đạt **6/6** trên desktop và mobile với bộ thử quản trị, thể loại và bình luận.
- Áp dụng trên D1 thật và đối chiếu cả **9 truyện**. Cả 9 giá trị `1` đều giữ nguyên, cùng toàn bộ các trường khác, index và khóa ngoại của bảng.
- Bản clone sau khi cập nhật trả HTTP 200 cho trang chủ, danh mục 9 truyện, chi tiết và bình luận. Yêu cầu đọc 64 byte audio trả HTTP 206.

Mã cập nhật nằm trong working tree của bản clone `ghien-audio-local`. Phần giải thích bảng novels đã được cập nhật để dùng tên cột mới. [Bảng giải thích toàn bộ cột novels](review-novel-name-2026-12-20.md)
