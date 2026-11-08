# Truyện kiểm thử 150 chương

Đã thêm một truyện riêng tên **Truyện kiểm thử 150 chương** vào D1 của bản QA cục bộ. Trang chi tiết hiển thị các nhóm **1–100** và **101–150**, đếm **0/150 chương có audio** và khóa nút phát. Truyện riêng giúp tìm và gỡ bộ dữ liệu thử theo một ID.

## Mở lại bản test trên máy này

Dữ liệu đã nạp vào `.qa/state` tại bản làm việc bên dưới. Chạy PowerShell và giữ cửa sổ mở trong lúc kiểm thử.

```powershell
Set-Location -LiteralPath 'C:\Users\phuc\.codex\visualizations\2026\09\29\01a0ec29-f501-7612-a0f0-1af1a0c27ebe\ghien-audio-site-2'
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js dev --config dist/server/wrangler.json --local --persist-to .qa/state --ip 127.0.0.1 --port 3011 --inspector-port 0
```

Mở [trang truyện kiểm thử](http://127.0.0.1:3011/novels/8f034d17-114d-48bd-a9fd-1bcaf0000150) khi Wrangler báo sẵn sàng. Nếu trạng thái QA đã được tạo lại và truyện trả 404, nạp lại tệp mẫu bằng lệnh sau tại cùng thư mục.

```powershell
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .qa/state --file scripts/fixtures/novel-150-upcoming.sql
```

## Dữ liệu và luồng hiển thị

`scripts/fixtures/novel-150-upcoming.sql` thêm một dòng vào `novels` và tạo các chương bằng dãy số SQLite.

```sql
WITH RECURSIVE chapter_numbers(number) AS (
  VALUES (1)
  UNION ALL
  SELECT number + 1 FROM chapter_numbers WHERE number < 150
), placeholders AS (
  SELECT number, printf('8f034d17-114d-48bd-a9fd-%012d', number) AS id
  FROM chapter_numbers
)
INSERT OR IGNORE INTO chapters (id, novel_id, data, audio_key, managed_by, revision)
```

Mỗi chương mang `status='UPCOMING'`, `durationSeconds=0`, `publishedAt=null` và `audio_key=''`. Truy vấn ở `features/novels/server/read-model.ts` lấy chương `UPCOMING` và chuyển thành `audioUrl:null`. `features/novels/domain/chapter-groups.ts` chia nhóm mỗi 100 số chương. Trang chi tiết hiển thị từ các bản ghi này.

Phạm vi lưu trữ gồm dữ liệu trong hai bảng có sẵn. Tệp SQL chạy riêng bên ngoài migrations và dùng ID cố định để nạp lại cùng bộ dữ liệu. Review đường hiển thị xác nhận việc dùng trạng thái `UPCOMING` phù hợp với chương chờ audio. Nút Báo lỗi vẫn xuất hiện theo giao diện hiện tại.

## Kiểm thử và trạng thái triển khai

- Wrangler `d1 execute DB --local ... --file scripts/fixtures/novel-150-upcoming.sql` chạy thành công hai câu lệnh. Nạp lần hai và đếm lại được **150 dòng**, cả 150 có `audio_key` rỗng.
- GET chi tiết truyện trên QA trả HTTP 200, đủ số chương 1 đến 150 theo thứ tự, `chapterCount=150`, `audioChapterCount=0` và 150 `audioUrl=null`.
- Trình duyệt hiển thị hai nhóm. Sau khi bấm 101–150, danh sách có đúng 50 mục từ chương 101 đến 150 với nút phát bị khóa.
- `node ./node_modules/vitest/vitest.mjs run tests/integration/display-fixture.test.ts tests/unit/chapter-groups.test.ts` đạt **5/5 test** trên 2 tệp.
- Tệp mẫu và báo cáo lưu cục bộ. Bản công khai chưa có truyện này vì công cụ Sites chỉ đọc được D1, trong khi thao tác lưu chương quản trị hiện chỉ hỗ trợ bản nháp hoặc chương xuất bản có audio. Bước triển khai Sites và cập nhật GitHub nằm ngoài lần chạy QA này.

Ảnh kiểm chứng ở nhóm 101–150. [Xem ảnh QA](<C:/Users/phuc/.codex/visualizations/2026/09/29/01a0ec29-f501-7612-a0f0-1af1a0c27ebe/qa-chapter-demo-150.jpg>).

