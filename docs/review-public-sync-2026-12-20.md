# Cập nhật Site công khai theo bản local

## Phạm vi

Đưa thay đổi từ `ghien-audio-local` lên Site Ghiền Audio công khai. Mã nguồn được áp dụng lên checkout riêng đồng bộ từ bản v61. Cấu hình `.openai/hosting.json` tiếp tục trỏ đến cùng Site, binding D1 `DB` và R2 `BUCKET`. Repo nội bộ Sites dùng để xuất bản. Repo GitHub nằm ngoài lần cập nhật này.

## Mã được đưa lên

| Tệp | Việc thực hiện |
| --- | --- |
| `drizzle/0019_rename_comments_body.sql` | Đổi tên cột chứa nội dung bình luận |
| `drizzle/0020_add_novel_name.sql` | Thêm cột tên truyện đọc từ JSON |
| `drizzle/0021_rename_novel_visibility_status.sql` | Đổi tên cột ẩn hoặc hiện truyện |
| `drizzle/0022_rename_reader_items.sql` | Đổi tên bảng mục thư viện |
| `db/schema.ts` | Đồng bộ tên cột và bảng trong Drizzle |
| `features/comments/components/comments.tsx`, `features/comments/server/comments.ts`, `features/comments/types.ts`, `app/globals.css` | Dùng tên `comment` từ form đến API và D1. Tên lớp CSS đổi, kiểu hiển thị giữ nguyên |
| `features/admin/server/admin.ts`, `features/catalog/server/read-model.ts`, `features/novels/server/media.ts` | Đọc cột `status` khi lọc truyện hoặc cấp quyền đọc ảnh và audio |
| `features/library/server/collections.ts`, `features/library/server/follows.ts` | Dùng bảng `collection_items` trong luồng theo dõi và bộ sưu tập |
| `db/compact-data.ts`, `server/health.ts` | Đọc tên bảng mới khi kiểm tra hệ thống và thống kê. Luồng chuyển từ schema cũ vẫn dùng tên bảng đúng với giai đoạn đó |

```sql
ALTER TABLE comments RENAME COLUMN body TO comment;
ALTER TABLE novels ADD COLUMN name TEXT GENERATED ALWAYS AS (json_extract(data, '$.title')) VIRTUAL;
ALTER TABLE novels RENAME COLUMN visible TO status;
ALTER TABLE reader_items RENAME TO collection_items;
```

Khi mở trang truyện, server lọc theo `novels.status=1` thay cho `novels.visible=1`. Cột này giữ nguyên giá trị 0 hoặc 1. API quản trị vẫn trả trường `visible` bằng truy vấn `status AS visible`. Trạng thái xuất bản trong JSON vẫn nằm ở `data.status`. Cột `name` tự đọc `data.title` mỗi khi truy vấn, nên thao tác sửa tên vẫn ghi đúng một nơi.

Trong form bình luận, payload `{action:'create', novelId, body:text}` được đổi thành `{action:'create', novelId, comment:commentText}`. Server kiểm tra cùng giới hạn 2.000 ký tự rồi ghi vào cột mới. Các luồng sửa, trả lời và đọc bình luận dùng cùng tên. Phần theo dõi và bộ sưu tập đổi tên bảng ở truy vấn, giữ các liên kết, ràng buộc và chỉ mục hiện có.

## Bảo toàn dữ liệu

Sites áp dụng migration trên D1 đang gắn với Site trước khi triển khai Worker mới. Cả bốn câu SQL đều là `ALTER TABLE`. Ảnh và audio tiếp tục đọc từ R2 công khai hiện tại. Trước khi cập nhật đã ghi nhận 9 truyện, 155 chương, 4 tài khoản, 6 bình luận và 7 mục thư viện. Các API công khai trả 10 đường dẫn ảnh R2 và 6 đường dẫn audio đọc được, tính cả các giọng bổ sung.

## Review và kiểm thử

- Kiểm tra diff trên nguồn v61. Cấu hình hosting, thư mục ảnh tĩnh và các migration đã áp dụng giữ nguyên.
- Bài E2E quản trị trong `tests/e2e/full-coverage.spec.ts` từng tìm ô tệp theo nhãn cũ. Giao diện hiện tạo ô tệp sau khi thêm một giọng. Bài kiểm thử được sửa theo thao tác đang dùng trên web. Đây là thay đổi của test.

```ts
await editor.getByRole('button', { name: 'Thêm giọng đọc', exact: true }).click();
await editor.getByLabel('Tên giọng đọc', { exact: true }).fill('Giọng đọc QA');
await editor.getByRole('region', { name: 'Giọng đọc' }).locator('input[type="file"]').setInputFiles('tests/fixtures/silence.mp3');
```

- `git diff --check` và `npm run typecheck` đạt.
- `npm test` đạt 420 bài trong 30 tệp.
- `node scripts/test-compact-database.mjs` đạt các kiểm tra dữ liệu cũ, quyền với bộ sưu tập, liên kết và chống cộng trùng lượt nghe.
- Chạy bốn migration trên SQLite có sẵn dữ liệu mẫu theo cấu trúc v61. Dữ liệu tài khoản, phiên, truyện, bình luận, tên và giá trị hiển thị, tham chiếu ảnh/audio, mục thư viện và chỉ mục được bảo toàn. Đổi `data.title` làm `name` tự cập nhật.
- Sites build thành công với cấu hình Worker dành cho Site.
- Tài khoản và tệp thử chỉ được tạo trong kiểm thử cục bộ. Xác minh trên Site công khai dùng thao tác đọc dữ liệu và đọc metadata của tệp.
