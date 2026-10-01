# Lộ trình Ghiền Audio — 5 giai đoạn, tổng 11 tuần

Thống nhất với chủ dự án ngày 2026-10-01. Đây là lịch và phạm vi ưu tiên hiện hành; danh sách 30 task trong `mvp-plan.md` là backlog kỹ thuật tham chiếu, không còn là thứ tự triển khai.

## Trạng thái và phân bổ

| Giai đoạn | Phạm vi | Thời lượng | Trạng thái |
|---|---|---|---|
| 0 | Xây khung, kết nối GitHub, dựng website và pipeline mẫu | Đã thực hiện | Hoàn tất theo xác nhận chủ dự án |
| 1 | Tối ưu UI/UX | 2 tuần | Đang thực hiện |
| 2 | Hoàn thiện dịch thuật | 3 tuần | Chưa bắt đầu |
| 3 | Hoàn thiện tạo giọng đọc | 1–2 tuần | Chưa bắt đầu |
| 4 | Chức năng phụ, tích hợp và hoàn thiện | Toàn bộ quỹ thời gian còn lại | Chưa bắt đầu |

Tổng dự án là 11 tuần, không phải cộng thêm 11 tuần cho mỗi lần cập nhật. Giai đoạn 4 nhận toàn bộ thời gian tiết kiệm khi các giai đoạn trước đạt nghiệm thu sớm. Nếu chưa tính thời gian giai đoạn 0, giai đoạn 1–3 dùng 6–7 tuần và còn 4–5 tuần; nếu giai đoạn 0 nằm trong ngân sách 11 tuần thì trừ thời gian đã dùng. Chưa chốt ngày khởi đầu dự án nên chưa gán ngày kết thúc hoặc mốc lịch cụ thể.

Hoàn tất giai đoạn 0 nghĩa là có nền tảng chạy được; không đồng nghĩa dịch thuật, TTS hay toàn bộ sản phẩm đã đạt chất lượng cuối cùng. Không tự tạo lịch chạy nền/nhắc việc từ lộ trình này.

## Giai đoạn 1 — UI/UX, 2 tuần

Mục tiêu: người dùng tìm truyện, mở truyện, nghe, tiếp tục nghe và quản lý thư viện thuận lợi trên desktop/mobile; quản trị viên hiểu trạng thái và thao tác Studio. Tập trung trải nghiệm hiện có, không mở rộng sang phát triển thuật toán dịch hoặc model giọng đọc.

### Tuần đầu: audit và chuẩn hóa

- [ ] Lập sổ lỗi có trang, thao tác tái hiện, kích thước màn hình, mức ảnh hưởng và bằng chứng trước/sau.
- [ ] Chuẩn hóa màu, chữ, khoảng cách, nút, input, thẻ truyện và trạng thái focus/disabled/busy.
- [ ] Rà trang chủ, tìm kiếm, thể loại, chi tiết truyện và danh sách chương.
- [ ] Rà player thu gọn/mở rộng, chuyển trang khi nghe, điều khiển bàn phím và vùng chạm.
- [ ] Chốt cách trình bày nhất quán cho loading, empty, error và thử lại.

### Tuần thứ hai: hoàn thiện luồng và nghiệm thu

- [ ] Rà thư viện, theo dõi, lịch sử và tiếp tục nghe; phản hồi rõ khi lưu thành công/thất bại.
- [ ] Rà Studio local: nhập chương, biên tập, duyệt, queue và trạng thái audio; tên nút/thông báo phản ánh đúng hành động.
- [ ] Kiểm tra tiêu đề dài, nhiều chương, dữ liệu rỗng, mất mạng và lỗi API bằng dữ liệu kiểm thử riêng.
- [ ] Rà keyboard/focus, nhãn hỗ trợ đọc màn hình, độ tương phản và reduced motion.
- [ ] Regression bằng click/nhập liệu thực tế, không chỉ mở URL trực tiếp.
- [ ] Tổng hợp bằng chứng, ghi giới hạn còn lại, chủ dự án nghiệm thu giai đoạn 1.

### Tiêu chí hoàn tất

- Không còn lỗi chặn luồng chính đã biết; lỗi nhỏ còn lại phải được ghi rõ và được chấp nhận khi nghiệm thu.
- Các trang chính không tràn ngang ở 320, 390, 768 và 1280 px; nội dung cuối trang cuộn tới được, không bị player che vĩnh viễn.
- Các nút thao tác mobile chính có vùng chạm ít nhất 44×44 px; focus nhìn thấy, dialog đóng được bằng bàn phím và trả focus hợp lý.
- Text thường đạt mục tiêu tương phản WCAG AA 4.5:1; không tuyên bố đạt toàn bộ accessibility khi chưa audit.
- Đi hết luồng tìm → mở truyện → nghe → chuyển trang → lưu → quay lại tiếp tục bằng tương tác người dùng.
- Lint/typecheck/build qua; kiểm tra tương tác phù hợp thay đổi; bản đã nghiệm thu được triển khai lên Sites.

### Điểm xuất phát

Sites v3 đã sửa lỗi Link, bìa tiếng Việt, bố trí nút mobile, thời lượng ngắn và khóa cuộn dialog. Các sửa này là nền tảng cho giai đoạn 1, chưa đánh dấu toàn bộ UI/UX hoàn tất. Xem `../runbooks/verification.md` để biết bằng chứng và giới hạn.

## Giai đoạn 2 — Dịch thuật, 3 tuần

1. Bộ mẫu EN/ZH có quyền sử dụng, rubric chất lượng và baseline; quản lý tên riêng, glossary và ngữ cảnh truyện.
2. Hoàn thiện prompt/context/version, luồng sửa/duyệt, chống mất nội dung, retry và xử lý chương dài.
3. Đánh giá trên bộ mẫu cố định; kiểm tra tính nhất quán nhiều chương và lưu bằng chứng trước/sau.

Nghiệm thu dựa trên mức đầy đủ, đúng nghĩa, nhất quán tên riêng và khả năng biên tập; không chỉ dựa trên job thành công hoặc tiếng Việt trôi chảy. Chốt ngưỡng cụ thể trên bộ mẫu khi bắt đầu giai đoạn.

## Giai đoạn 3 — Tạo giọng đọc, 1–2 tuần

- Chọn giọng và quyền sử dụng; preview, từ điển phát âm, ngắt nghỉ và phân đoạn.
- Kiểm tra chương dài, ghép đoạn, âm lượng, phát âm tên riêng, đoạn thiếu/lặp và tạo lại từng đoạn.
- Nghiệm thu bằng nghe mẫu thực tế cùng kiểm tra kỹ thuật; ghi thời gian xử lý và tài nguyên trên máy đã cài.

Hoàn tất sớm ở tuần đầu thì chuyển quỹ còn lại sang giai đoạn 4, không kéo dài chỉ để đủ tuần.

## Giai đoạn 4 — Chức năng phụ và hoàn thiện

Ưu tiên theo ảnh hưởng, phụ thuộc và quỹ thời gian còn lại. Backlog ứng viên: tài khoản người nghe/đồng bộ thiết bị, đồng bộ xuất bản thuận tiện hơn, quản lý danh mục, SEO, thống kê, backup/restore, vận hành, hiệu năng và hồi quy toàn hệ thống. Đây là danh sách ứng viên, không mặc định cam kết tất cả trong 11 tuần.

Domain riêng và cấu hình hosting theo thông tin chủ dự án cung cấp. Kết thúc bằng nghiệm thu end-to-end, tài liệu vận hành và danh sách giới hạn được chấp nhận.

## Quy tắc cập nhật

- Mỗi đợt sửa ghi thay đổi, bằng chứng kiểm tra, trạng thái triển khai và lỗi còn lại.
- Không đánh dấu hoàn tất chỉ vì hết thời gian; báo phần chưa đạt và điều chỉnh phạm vi.
- Lỗi chặn hoạt động đang có vẫn được sửa khi phát hiện, dù thuộc phần kỹ thuật của giai đoạn sau.
- Chuyển giai đoạn khi đạt tiêu chí và chủ dự án xác nhận; không tự kéo thêm tính năng vào giai đoạn 1.
