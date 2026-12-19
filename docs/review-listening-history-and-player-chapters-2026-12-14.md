# Xóa từng mục lịch sử và tìm chương trong trình phát

Ngày 14/12/2026

## Xóa một chương khỏi lịch sử nghe

Trang **Lịch sử nghe** có nút thùng rác cạnh nút nghe tiếp. Nút xóa nhắm theo ID của chương, nên những chương khác của cùng truyện vẫn xuất hiện. Nếu chương đang phát, audio vẫn tiếp tục.

`features/listening/components/history.tsx` chuyển hành động xóa vào dòng lịch sử. `features/listening/components/listening.tsx` chỉ dựng nút trên các dòng được truyền `onRemove`.

```tsx
<ProgressRow key={item.chapter.id} item={item} onRemove={remove} />
```

Trong `features/listening/components/player-context.tsx`, thao tác xóa ghi lại danh sách cục bộ và báo cho giao diện đọc lại.

```ts
function removeProgress(chapterId: string) {
  const history = readLocalProgress().filter(item => item.chapter.id !== chapterId);
  localStorage.setItem(scopedDeviceKey(PROGRESS_KEY), JSON.stringify(history));
  if (pendingHistoryChapter.current === chapterId) pendingHistoryChapter.current = null;
  window.dispatchEvent(new Event('ghien:progress'));
}
```

Trước đây trình phát tự đưa chương hiện tại vào lịch sử mỗi lần lưu. Bây giờ, nếu mục đã vắng trong lịch sử, chỉ một lần phát mới cho phép tạo lại mục. Nhờ vậy, tự lưu khi rời trang hoặc khôi phục trình phát không làm chương vừa xóa xuất hiện lại. Lỗi ghi được báo trên trang lịch sử.

## Danh sách chương trong trình phát mở rộng

`features/listening/components/player.tsx` thay đoạn `queue.map(...)` hiển thị toàn bộ chương bằng một khung riêng khi mở trình phát. Khung có số chương, vùng cuộn và đánh dấu chương hiện tại. `app/globals.css` tạo khoảng cách 24 px với phần cài đặt và định kích thước hàng để dễ chạm trên điện thoại.

```tsx
const chapters = useMemo(() => /^\d+$/.test(term)
  ? queue.filter(chapter => chapter.number === Number(term))
  : selectChapters(queue, group, term, false), [queue, group, term]);
const visible = chapters.slice(0, 100);
```

Bộ chọn dùng lại nhóm 100 chương của trang chi tiết. Khi mở, nhóm chứa chương hiện tại được ưu tiên. Tìm bằng số lấy đúng số chương, tìm bằng tên dùng cách xử lý tiếng Việt của bộ lọc hiện có. Tìm kiếm xét toàn bộ hàng chờ và giới hạn 100 kết quả trên một lượt hiển thị. Sau khi chọn chương từ ô tìm kiếm, xóa từ khóa sẽ hiện nhóm của chương vừa chọn.

## Review và kiểm thử

Dùng lại sự kiện cập nhật lịch sử, nút phát, bộ lọc chương và trình phát hiện có. Xóa mục chỉ thao tác trên dữ liệu tiến độ cục bộ của hồ sơ trình duyệt. Bài kiểm thử giao diện dùng dữ liệu QA cục bộ, có một hàng chờ 205 chương để thử chuyển nhóm, tìm và phát chương cuối.

- `npm run typecheck`, `npm run lint` và build Sites đạt. `npm test` đạt 418/418.
- Playwright đạt 10/10 trên desktop và mobile cho xóa mục, giới hạn lịch sử, điều khiển phát và tìm chương. Bài xóa mục kiểm tra audio tiếp tục phát, mục khác còn nguyên, mục đã xóa vẫn vắng sau tải lại, và có thể tạo mục mới khi phát lại chương.
- Máy chủ QA ghi thông báo mất kết nối trong lúc kịch bản đóng luồng audio để tải lại trang. Các kiểm tra phát, tải lại và nghe tiếp đều đạt.
