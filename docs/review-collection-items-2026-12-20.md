# Đổi tên bảng thư viện thành `collection_items`

Bảng `collection_items` trên D1 `ghien-audio-db` lưu một dòng cho mỗi liên kết giữa người nghe và truyện. `kind` cho biết đó là lượt theo dõi (`follow`), yêu thích (`favorite`) hay một truyện nằm trong bộ sưu tập (`collection`). Khi `kind = 'collection'`, `collection_id` trỏ đến danh sách tương ứng trong bảng `collections`.

## Mã đã đổi

[Migration đổi tên bảng](../drizzle/0022_rename_reader_items.sql)

```sql
ALTER TABLE reader_items RENAME TO collection_items;
```

[Định nghĩa bảng trong mã](../db/schema.ts#L48)

```diff
- export const readerItems = sqliteTable('reader_items', {
+ export const collectionItems = sqliteTable('collection_items', {
```

Các truy vấn của thư viện, đếm lượt theo dõi, hồ sơ người dùng và gộp dữ liệu khi đăng nhập đã dùng tên mới. Kiểm tra tình trạng server và thống kê quản trị cũng đọc `collection_items`. [Truy vấn bộ sưu tập](../features/library/server/collections.ts) · [Truy vấn theo dõi](../features/library/server/follows.ts) · [Kiểm tra tình trạng server](../server/health.ts)

## Thứ tự nâng cấp

Migration `0010` đã gỡ bảng bộ sưu tập đời đầu. Migration `0022` mới dùng lại tên đó cho bảng thư viện hiện tại. Nhánh gộp dữ liệu lịch sử vẫn đọc tên bảng theo schema tại thời điểm đó. Kiểm thử chạy từ dữ liệu cũ qua cả hai mốc và so từng dòng trước và sau khi đổi tên. [Dọn bảng đời đầu](../drizzle/0010_gray_supernaut.sql) · [Kiểm thử nâng cấp dữ liệu](../scripts/test-compact-database.mjs)

Lệnh đổi tên giữ các cột, khóa ngoại và chỉ mục của bảng. SQLite đổi tên chỉ mục khóa chính do hệ thống quản lý theo tên bảng mới. Ba chỉ mục nghiệp vụ giữ nguyên tên và điều kiện. [Tài liệu SQLite về ALTER TABLE RENAME](https://www.sqlite.org/lang_altertable.html#altertabrename)

## Kết quả kiểm tra

- D1 giữ nguyên cả **7 dòng**, gồm **5 mục theo dõi** và **2 mục trong bộ sưu tập**. Đã xác minh 4 chỉ mục và 2 khóa ngoại sau khi đổi tên.
- TypeScript và build đạt. `npm test` đạt **420/420**. Kịch bản nâng cấp `test-compact-database.mjs` đạt với schema cũ và mới sau khi sửa cách đặt tên tệp build kiểm thử.
- Playwright đạt **6/6** trên desktop và mobile cho theo dõi, lưu yêu thích và quản lý bộ sưu tập. Bản clone nối D1 thật trả HTTP 200 cho health, thư viện, theo dõi và bộ sưu tập.

Mã cập nhật nằm trong working tree của bản clone `ghien-audio-local`. Danh mục các bảng D1 cũng đã cập nhật tên bảng này. [Schema D1](../db/schema.ts)
