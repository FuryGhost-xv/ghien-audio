# Hiển thị Thư Viện Sau Nửa Đêm trong danh mục công khai

Trước đây, hàm đọc chi tiết trả truyện cho đúng UUID nhưng danh sách trang chủ và tìm kiếm chỉ lấy truyện từ bảng `novels`. Vì vậy trang chi tiết mở được qua liên kết, còn thẻ truyện vắng trong danh mục.

`features/novels/server/chapter-demo.ts` xuất `chapterDemoNovel` để dùng cùng tên, bìa và số chương ở trang chi tiết lẫn danh mục. Dữ liệu chương vẫn được sinh khi mở chi tiết. Ngày cập nhật dùng thời điểm xuất bản bìa mới.

`features/catalog/server/read-model.ts` dùng tập truyện công khai chung cho danh sách, phân trang và tìm kiếm.

```sql
WITH public_novels AS (
  SELECT id, data, rowid AS catalog_order, 0 AS is_demo
  FROM novels WHERE visible=1 AND id<>?
  UNION ALL
  SELECT ?, ?, 0, 1
)
```

Tham số lấy từ truyện mẫu hiện có. Điều kiện ID giúp gộp đúng một lần ngay cả khi dữ liệu QA cũ đã chứa cùng ID. Truy vấn đếm và phân trang dùng tập này, ưu tiên truyện mẫu ở đầu mục **Tất cả truyện**. Tìm kiếm áp dụng bộ lọc tên đang dùng. `features/catalog/server/routes.ts` gọi chung hàm `readCatalogPage` thay cho đoạn phân trang riêng.

`features/novels/types.ts` truyền cờ `displayOnly` tới thẻ. `features/novels/components/novel-card.tsx` dùng `!novel.displayOnly` để chỉ hiện nút theo dõi với truyện có thể theo dõi. Thẻ mẫu vẫn mở đúng URL chi tiết.

Thay đổi nằm ở dữ liệu đọc và phần hiển thị thẻ. D1 và R2 dùng cấu hình hiện tại. Bảng xếp hạng tiếp tục lấy lượt nghe từ bản ghi phát hành.

Kiểm tra kiểu dữ liệu, build Sites và `git diff --check` đạt. Vitest đạt **216/216** trong **21/21** tệp. Các ca hồi quy hiện xác nhận bản ghi QA cũ không gây trùng, tìm tên không dấu trả đúng truyện, và hai trang cộng lại đủ 48 ID riêng biệt.

Phát hành qua kho nguồn nội bộ Sites. Biên nhận và kết quả kiểm tra công khai được ghi sau khi triển khai.
