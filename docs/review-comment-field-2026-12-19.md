# Đổi trường nội dung bình luận thành `comment`

D1 `ghien-audio-db` và bản clone Ghiền Audio dùng cùng tên `comment` cho nội dung bình luận. Sáu bản ghi trước khi đổi đã được đối chiếu nguyên vẹn sau migration.

## Mã đã đổi

| Vị trí | Trước | Sau |
| --- | --- | --- |
| [db/schema.ts](../db/schema.ts#L34) | `body:text('body').notNull()` | `comment:text('comment').notNull()` |
| [features/comments/components/comments.tsx](../features/comments/components/comments.tsx#L63) | Form gửi `body:text` và hiển thị `item.body`. | Form gửi `comment:commentText` và hiển thị `item.comment`. Form sửa và phản hồi cùng dùng khóa `comment`. |
| [features/comments/server/comments.ts](../features/comments/server/comments.ts#L41) | API nhận `body:content`, ghi vào cột `body` và trả trường `body`. | API nhận `comment:commentText`, ghi vào cột `comment` và trả trường `comment`. |
| [features/comments/types.ts](../features/comments/types.ts#L3) | Kiểu dữ liệu bình luận khai báo `body:string`. | Kiểu dữ liệu bình luận khai báo `comment:string`. |
| [features/comments/server/routes.ts](../features/comments/server/routes.ts#L2) | Hàm đọc JSON được đặt bí danh `body`. | Route gọi trực tiếp `readJsonBody(request)` để đọc dữ liệu yêu cầu HTTP. |

Migration [0019_rename_comments_body.sql](../drizzle/0019_rename_comments_body.sql) chứa đúng một lệnh.

```sql
ALTER TABLE comments RENAME COLUMN body TO comment;
```

Ví dụ mã thật của form tạo bình luận.

```tsx
if(await action({action:'create',novelId,comment:commentText},'Đã gửi bình luận.')){setCommentText('');setPage(1);}
```

API kiểm tra dữ liệu gửi lên và truyền `input.comment` vào câu SQL. Khi đọc, hàm `toStoryComment` trả đúng trường mà giao diện dùng.

```ts
comment:row.deleted_at?'Bình luận đã được gỡ.':row.comment
```

Đổi tên cột trực tiếp giúp giữ bản ghi hiện có, cùng khóa và quan hệ của bình luận. Tên `body` trong câu SQL trên là tên cột mà migration cần tìm ở database trước phiên bản này. API hiện hành và bài kiểm thử chức năng đều dùng `comment`. [Tài liệu SQLite về đổi tên cột](https://www.sqlite.org/lang_altertable.html#altertabrenamecol)

## Review và kiểm thử

- Đã rà đường đi của trường qua form tạo, sửa, phản hồi, JSON trả về và truy vấn D1. Chỉ có một cột lưu nội dung. Các bài kiểm thử quyền sửa, giới hạn gửi, gỡ và hoàn tác đều đạt.
- `npm run typecheck` đạt. `npm test` đạt **420/420**. Bài Playwright `E-COMMENTS` đạt trên desktop và mobile với Chrome có sẵn, dùng dữ liệu thử riêng.
- Mô phỏng migration giữ nguyên nội dung bình luận và phản hồi, ID, trạng thái gỡ, index và khóa ngoại. Trên D1 thật, cả **6 bản ghi** đều khớp trước và sau. API bản clone trả HTTP 200 khi kiểm tra cả 9 truyện, với 4 bình luận gốc hiển thị dùng trường `comment`.
- Lệnh build trực tiếp gặp lỗi Windows khi dọn `dist`. Bản build từ cùng mã nguồn trong thư mục kiểm thử riêng đã thành công và được chép, đối chiếu vào thư mục `dist` của bản clone.

Thay đổi mã nằm trong working tree của nhánh `codex/ghien-audio-current`. Migration đã áp dụng trên D1 `ghien-audio-db` mà bản clone sử dụng.
