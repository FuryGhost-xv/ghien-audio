# Sửa bảng xếp hạng theo lượt nghe

## Nguyên nhân

Bảng xếp hạng sắp theo số người nghe khác nhau. Trên bản công khai trước khi sửa, Top Tháng hiển thị 1 cho “lại một ngày mới” trong khi D1 có 6 lượt hợp lệ. “Kẻ Du Hành Giữa Những Vì Sao” hiển thị 2 trong khi D1 có 6 lượt. Mỗi lượt hợp lệ đã có một bản ghi riêng trong `listening_completions`.

## Đọc và hiển thị bảng xếp hạng

[features/catalog/server/read-model.ts](../features/catalog/server/read-model.ts) dùng chung truy vấn cho dữ liệu trang chủ và API. Trước đây cột dùng để sắp xếp là `listeners`.

```sql
COUNT(DISTINCT p.listener) AS listeners
...
ORDER BY listeners DESC, json_extract(n.data, '$.updatedAt') DESC, n.id ASC
```

Sau khi sửa, truy vấn đếm bản ghi của chương công khai trong khoảng thời gian đang xem. `COUNT(p.chapter_id)` trả 0 khi truyện chưa có lượt. Khi bằng lượt, thứ tự vẫn dựa trên thời điểm cập nhật và ID.

```sql
SELECT n.data, COUNT(p.chapter_id) AS listens, COUNT(DISTINCT p.listener) AS listeners
...
LEFT JOIN listening_completions p ON p.chapter_id = c.id AND p.completed_at >= ?
...
ORDER BY listens DESC, json_extract(n.data, '$.updatedAt') DESC, n.id ASC
```

[features/catalog/server/routes.ts](../features/catalog/server/routes.ts) và [features/catalog/types.ts](../features/catalog/types.ts) trả thêm `listens` để giao diện mới đọc. API vẫn trả `listeners` đúng với ý nghĩa số người khác nhau cho các trang đã mở và dùng mã cũ. [features/catalog/components/story-ranking.tsx](../features/catalog/components/story-ranking.tsx) hiển thị `listens` với nhãn “lượt nghe”. [features/catalog/server/home-snapshot-cache.ts](../features/catalog/server/home-snapshot-cache.ts) tăng khóa cache từ v1 lên v2 để trang chủ đọc cấu trúc có trường mới.

Ví dụ cùng một người có hai lượt hợp lệ ở hai chương và thêm một lần nghe lại từ đầu đủ điều kiện trong tuần. Top Tuần tính 3 lượt. Top Ngày, Tuần, Tháng xét 24 giờ, 7 ngày và 30 ngày gần nhất, theo thời điểm truy vấn. Tổng lượt trên trang chi tiết tính mọi thời điểm.

## Giữ đúng khoảng thời gian khi gửi lại

[features/listening/server/listening-completions.ts](../features/listening/server/listening-completions.ts) trước đây dời thời điểm của lượt cũ nếu lần gửi lại mang thời điểm mới hơn.

```sql
ON CONFLICT(listener,chapter_id,playback_id) DO UPDATE
  SET completed_at=MAX(listening_completions.completed_at,excluded.completed_at)
  WHERE excluded.playback_id=''
ON CONFLICT DO NOTHING
```

Điều kiện mới giữ thời điểm của lần ghi đầu khi có mã lần phát. Ví dụ nghe đủ từ hôm kia rồi gửi lại cùng mã hôm nay vẫn chỉ có một lượt và lượt đó không đi vào Top Ngày. Nhánh cũ không có mã lần phát giữ cách cập nhật trước đây để tương thích. Khóa chống trùng và cách tổng hợp số lượt nghe của truyện được dùng lại. Dữ liệu thời điểm đã ghi ở bản cũ giữ theo bản ghi hiện có.

## Kiểm thử và review

- [tests/api/routes.test.ts](../tests/api/routes.test.ts) kiểm tra nghe lại, nghe hai chương, gửi trùng mã, mốc ngày/tuần/tháng và bỏ qua chương nháp, truyện ẩn hoặc lượt ngoài khoảng.
- [tests/integration/public-content.test.ts](../tests/integration/public-content.test.ts) kiểm tra dữ liệu Top Tháng mà trang chủ nhận trực tiếp từ server.
- Trước sửa, 3 ca hồi quy thất bại. Sau sửa, `npm test` đạt 357/357 ca trong 31 tệp. `npm run typecheck`, `npm run lint`, `npm run build` và `git diff --check` đều đạt.
- `npm run security:secrets` với Gitleaks 8.30.1 quét thư mục và 22 commit gốc, không phát hiện secret.
- Review kiểm tra giữ kết quả 0 cho truyện chưa có lượt, dùng chung truy vấn cho API và trang chủ, giữ tương thích trường `listeners` và giữ thời điểm của lượt gửi lại. Không cần migration, bảng mới, thiết lập môi trường hay thư viện mới.
- Bảng lấy số mới khi tải lại dữ liệu. Thay đổi này không thêm cơ chế tự làm mới liên tục giữa các máy.

## Trạng thái triển khai

Bản sửa dựa trên commit v65 `8287b14` và được đưa lên Worker `ghien-audio` bằng Cloudflare Versions. Phiên bản `557e3065-9371-43da-8f01-2eff747d9488` phục vụ 100% lưu lượng khi kiểm tra. Các liên kết D1, R2, Gmail và ba Secret AI được xác nhận có trong phiên bản này.

API công khai trả “lại một ngày mới” 6 lượt ở cả Top Ngày, Tuần và Tháng. “Kẻ Du Hành Giữa Những Vì Sao” có 5 lượt trong tuần và 6 lượt trong tháng. Trang chủ đã render nhãn “lượt nghe” và `/api/health` trả HTTP 200. Các phép kiểm tra trên web công khai chỉ đọc dữ liệu.

Mã và báo cáo đi cùng bản cập nhật nhánh `codex/ghien-audio-current`.
