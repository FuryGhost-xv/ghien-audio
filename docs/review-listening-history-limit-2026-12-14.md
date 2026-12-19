# Giới hạn lịch sử nghe còn 20 chương

Ứng dụng giữ **20 chương có tiến độ được lưu gần nhất** trong mỗi hồ sơ trình duyệt. Thêm chương thứ 21 sẽ bỏ tiến độ của chương cũ nhất. Nghe lại một chương đã có cập nhật dòng đó và đưa lên đầu.

## Code và luồng

`features/listening/types.ts` khai báo giới hạn dùng chung cho trình phát và phần nhập tiến độ của khách.

```ts
export const PROGRESS_KEY = 'ghien-audio:progress:v1';
export const PROGRESS_HISTORY_LIMIT = 20;
```

`features/listening/components/player-context.tsx` trước đây cắt danh sách bằng `.slice(0, 100)` sau khi lưu. Giờ trình phát đưa mục mới lên đầu, bỏ dòng trùng chương rồi cắt theo giới hạn chung.

```ts
[
  entry,
  ...readLocalProgress().filter((item) => item.chapter.id !== entry.chapter.id),
].slice(0, PROGRESS_HISTORY_LIMIT)
```

Khi đọc danh sách cũ có hơn 20 chương hợp lệ, trình phát giữ 20 mục đầu và ghi danh sách rút gọn vào khóa hiện tại. Thứ tự lưu đã là từ mới đến cũ. Nếu trình duyệt từ chối ghi, trang vẫn hiển thị 20 mục đầu.

`features/accounts/client/device-identity.ts` cũng dùng giới hạn này sau khi nhập và gộp tiến độ của khách. Hàng đợi tải lượt nghe lên máy chủ vẫn có giới hạn riêng là 100, vì hàng đợi phục vụ đồng bộ lượt nghe.

## Review và kiểm thử

Thay đổi áp dụng cho tiến độ lưu trong trình duyệt. Dùng lại khóa lưu, cách sắp xếp và logic loại trùng hiện có.

`tests/e2e/website.spec.ts` kiểm tra một danh sách cũ 23 mục còn đúng 20 khi mở lịch sử. Sau khi phát và tạm dừng một chương mới, test kiểm tra chương vừa nghe đứng đầu và chương cũ nhất bị bỏ khỏi bộ nhớ.

`npm run typecheck`, `npm run lint` và build Sites đạt. `npm test` đạt 418/418. Playwright đạt 6/6 lượt kiểm tra lịch sử, trình phát và mốc 180 giây trên desktop và mobile với dữ liệu QA cục bộ.
