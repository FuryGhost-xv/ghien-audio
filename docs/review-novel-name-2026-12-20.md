# Các cột trong bảng Truyện (`novels`)

Bảng `novels` lưu **một dòng cho mỗi truyện**. Bản ghi chương và các giọng đọc nằm ở bảng `chapters`. Tệp ảnh và audio nằm trong R2 hoặc ở đường dẫn nguồn mà truyện đang dùng.

## Các cột chính

| Cột | Ý nghĩa |
| --- | --- |
| `id` | Mã riêng của truyện. URL trang chi tiết và các bảng như `chapters`, `comments`, `reader_items` dùng mã này để biết dữ liệu thuộc truyện nào. |
| `name` | Tên truyện hiện riêng trong D1. Giá trị tự lấy từ `data.title` khi đọc. |
| `data` | Bộ thông tin của truyện dưới dạng JSON. Một ô có thể chứa tên, tác giả, mô tả, ảnh, thể loại và các số đếm. |
| `status` | `1` cho phép truyện xuất hiện ở khu vực công khai. `0` ẩn truyện khỏi khu vực đó. |
| `admin_overrides` | Các giá trị quản trị viên đã đặt riêng, ví dụ ảnh bìa hoặc tên. Khi đồng bộ thông tin từ nguồn xuất bản, web ưu tiên giá trị đã đặt trong cột này cho trường tương ứng. |
| `revision` | Số phiên bản của truyện. Khi hai người cùng sửa, server dùng số này để phát hiện bản chỉnh sửa đã cũ trước khi cập nhật. |
| `owner_id` | Mã tài khoản phụ trách truyện, liên kết với `users.id`. `NULL` nghĩa là chưa gán chủ. |
| `deleted_at` | Thời điểm truyện được đưa vào thùng rác. `NULL` nghĩa là truyện chưa bị đưa vào thùng rác. |

## 21 trường có trong JSON của D1 hiện tại

| Trường | Ý nghĩa |
| --- | --- |
| `id` | Bản sao mã truyện trong JSON để web dùng khi trả thông tin truyện. |
| `title` | Tên chính dùng trên trang chủ, tìm kiếm và trang chi tiết. |
| `alternativeTitle` | Tên khác nếu truyện có nhiều tên. |
| `author` | Tên tác giả dùng để hiển thị và tìm kiếm. |
| `sourceLanguage` | Mã ngôn ngữ của nguồn truyện, ví dụ `vi`. |
| `description` | Phần giới thiệu hoặc tóm tắt truyện. |
| `coverUrl` | Đường dẫn ảnh đại diện dọc dùng ở thẻ truyện. |
| `backgroundUrl` | Đường dẫn ảnh bìa ngang dùng làm ảnh nền. |
| `genres` | Danh sách thể loại dùng khi phân loại và lọc truyện. |
| `tags` | Danh sách nhãn bổ sung cho truyện. |
| `status` | Trạng thái nội dung, ví dụ `ONGOING` đang cập nhật, `COMPLETED` trọn bộ hoặc `PAUSED` tạm dừng. |
| `audioReleaseStatus` | Trạng thái phát hành audio, ví dụ `UPCOMING` sắp ra mắt hoặc `UPDATING` đang cập nhật audio. |
| `chapterCount` | Số chương hiển thị của truyện. Luồng cập nhật đếm các chương đã xuất bản có audio và các chương đã khai báo sắp ra mắt. |
| `audioChapterCount` | Số chương đã xuất bản và có audio để phát. |
| `totalDurationSeconds` | Tổng thời lượng audio của truyện tính bằng giây. |
| `listeningCount` | Tổng lượt nghe hợp lệ được tính từ các chương đã xuất bản của truyện. |
| `followers` | Số lượt theo dõi truyện. |
| `rightsStatus` | Trạng thái xác minh quyền đăng. Giá trị khởi tạo trong mã là `UNVERIFIED`. |
| `voiceName` | Tên giọng đọc ở cấp truyện, dùng làm tên dự phòng khi chương thiếu nhãn giọng. |
| `defaultVoiceId` | Ô lưu mã giọng mặc định ở cấp truyện khi có dữ liệu. |
| `updatedAt` | Thời điểm cập nhật của truyện, dùng khi sắp xếp theo truyện mới cập nhật. |

Các trường như `alternativeTitle`, `voiceName` và `defaultVoiceId` có thể trống. Danh sách trên lấy từ các khóa hiện có ở 9 truyện trong D1. [Định nghĩa bảng novels](../db/schema.ts#L3) · [Kiểu Novel trong mã web](../features/novels/types.ts#L1)

## Mã đã chỉnh

Trước đây, khi mở bảng `novels`, muốn đọc tên truyện phải tìm trường `title` trong ô JSON. Cột `name` mới hiển thị riêng tên này. Trang quản trị vẫn ghi tên vào `data.title`. D1 tự tính `name` từ giá trị đó mỗi lần đọc, nên khi đổi tên truyện chỉ cần cập nhật ở một chỗ. [Tài liệu D1 về lấy giá trị cột từ JSON](https://developers.cloudflare.com/d1/sql-api/query-json/)

[Migration thêm cột name](../drizzle/0020_add_novel_name.sql)

```sql
ALTER TABLE novels ADD COLUMN name TEXT GENERATED ALWAYS AS (json_extract(data, '$.title')) VIRTUAL;
```

[Định nghĩa cột trong mã nguồn](../db/schema.ts#L3)

```ts
name: text('name').generatedAlwaysAs(() => sql`json_extract(data, '$.title')`, { mode: 'virtual' })
```

Có thể xem danh sách tên gọn trong D1 Studio bằng truy vấn chỉ đọc sau.

```sql
SELECT id, name, status, revision, owner_id, deleted_at
FROM novels
ORDER BY name;
```

## Kiểm tra

- Mô phỏng trên SQLite xác nhận thêm cột giữ nguyên dữ liệu gốc. Tên hiển thị cập nhật khi đổi `title` và có sẵn khi thêm truyện mới.
- `npm run typecheck` đạt. `npm test` đạt **420/420** ở lần chạy lại. Lần đầu có một bài liên quan đến giới hạn đăng nhập chạy qua mốc đổi khung thời gian.
- Đã áp dụng trên D1 `ghien-audio-db`. Đối chiếu **9/9 truyện** cho thấy `name` bằng `data.title` và toàn bộ các giá trị cũ giữ nguyên.
- Hai tệp mã thay đổi là định nghĩa bảng và migration. Thay đổi nằm trong working tree của bản clone `ghien-audio-local`.
