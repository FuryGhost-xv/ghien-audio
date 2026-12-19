# Quy chuẩn hình ảnh Ghiền Audio

## Bìa truyện

| Thuộc tính | Quy chuẩn |
| --- | --- |
| Định dạng | WebP |
| Kích thước | 1200 × 1600 px |
| Tỉ lệ | 3:4 |
| Không gian màu | sRGB |
| Dung lượng | Tối đa 1,5 MB |
| Chất lượng xuất | WebP quality 90 |

Đặt nhân vật, khuôn mặt và điểm nhấn trong **55% vùng giữa ảnh**. Chừa vùng an toàn khoảng 10% ở bốn cạnh. Không chèn tên truyện, logo hoặc watermark vào ảnh; giao diện hiển thị chữ riêng để chữ luôn sắc nét và dễ thay đổi.

Website dùng cùng bìa ở nhiều khung:

- Thẻ bìa chuẩn: 3:4.
- Poster trang chi tiết: 2:3, được cắt nhẹ bằng `object-fit: cover`.
- Thẻ danh mục ngang: 16:10, lấy vùng giữa của ảnh.
- Nền trang chi tiết: phủ rộng và làm tối.

Vì vậy chủ thể không nên nằm sát cạnh ảnh. Bìa cần có phong cảnh hoặc texture tiếp tục ra bốn phía để phần cắt ngang vẫn tự nhiên.

Chuẩn hóa ảnh trước khi đăng:

```powershell
npm run cover:normalize -- "duong-dan/anh-goc.png" "public/covers/ten-truyen.webp"
```

Lệnh dùng Sharp để tự xoay theo metadata, cắt giữa theo điểm chú ý, chuyển sang sRGB và xuất WebP 1200 × 1600 px. Lệnh sẽ dừng nếu kết quả sai kích thước hoặc vượt 1,5 MB.

## Tải ảnh trực tiếp trong quản trị

- Truyện mới: chọn **Thêm truyện**, tạo truyện ẩn, rồi thêm ảnh trong màn hình chỉnh sửa tự mở.
- Truyện đã có: **Quản lý truyện → Chỉnh sửa → Thông tin truyện**.
- Chọn **Chọn ảnh bìa**, kiểm tra ảnh xem trước rồi bấm **Lưu ảnh bìa**. Ảnh được lưu riêng; các thay đổi tên/mô tả vẫn cần bấm **Lưu thông tin**.
- Nhận JPG, PNG hoặc WebP, tối đa **8 MB**. Kích thước **1200 × 1600 px, tỉ lệ 3:4** ở trên là khuyến nghị để hiển thị đẹp; không bắt buộc crop/resize khi tải từ quản trị.
- Chỉ nhận ảnh tĩnh, tối đa 8192 px mỗi cạnh và 40 triệu điểm ảnh; không nhận SVG hoặc ảnh động.
- Website lưu nguyên file tải lên, không tự nén, thu nhỏ hoặc tạo các bản ảnh khác. CSS vẫn cắt phần hiển thị theo khung mà không sửa file gốc.
- Quản trị viên xem được ảnh của truyện đang ẩn. Ảnh R2 chỉ công khai khi truyện được hiển thị; đổi ảnh không tự xuất bản truyện.

Chuẩn hóa bằng lệnh Sharp là lựa chọn chuẩn bị ảnh ngoài website, không phải bước chạy tự động trong luồng quản trị.

## Ảnh nền riêng trong tương lai

Nếu sau này tách ảnh nền khỏi bìa, dùng WebP **1920 × 1080 px**, tỉ lệ **16:9**, sRGB, tối đa **2 MB**. Giữ điểm nhấn trong 60% vùng giữa vì hai cạnh có thể bị cắt trên màn hình hẹp. Hiện tại trang chi tiết dùng chính ảnh bìa làm nền mờ.
