# Báo cáo thay đổi cách tính lượt nghe

## Quy tắc

| Thao tác | Lượt nghe cộng cho truyện |
| --- | --- |
| Cùng một người nghe đủ điều kiện ở 10 chương | 10 |
| Nghe đủ 3 phút rồi tiếp tục đến hết chương | 1 |
| Nghe đủ 3 phút, dừng ở phút 5 rồi quay lại nghe tiếp từ phút 5 | Vẫn là 1 |
| Phát lại chương từ đầu và lần phát mới cũng đủ điều kiện | Thêm 1 |
| Nghe trọn một chương ngắn dưới 3 phút | 1 |
| Tua thẳng đến cuối khi chưa nghe đủ 3 phút | 0 |

Thời gian 3 phút là thời gian phát. Ví dụ, phát 4 phút nội dung ở tốc độ 2× tương đương 2 phút nghe. Tạm dừng, chờ tải và đoạn bị tua qua không đóng góp thời gian. Nếu trình phát vẫn giữ lần phát hiện tại, tạm dừng rồi bấm phát sẽ tiếp tục lần đó. Khôi phục từ vị trí đã lưu khi mở lại trang không tạo lần phát mới.

## Trình phát

Tệp `features/listening/components/player-context.tsx`. Trước đây biến `listenedSeconds` theo dõi mốc 180 giây nhưng máy chủ chỉ lưu một bản ghi mỗi cặp người nghe và chương. Nay mỗi lần phát từ đầu có một mã riêng. Hai điều kiện dùng chung đoạn gửi sau đây.

```tsx
const finishListen = () => {
  const run = listeningRun.current;
  if (!track || !run || run.sent) return;
  run.sent = true;
  void recordDeviceCompletion(track.novel.id, track.chapter.id, run.id)
    .catch(() => setSyncNote('Chưa cập nhật được lượt nghe.'));
};
```

Trình phát lấy chênh lệch thời gian audio và chia cho tốc độ phát để theo dõi 180 giây. Độ phủ từ đầu chương được theo dõi riêng để nhận biết chương ngắn đã nghe trọn. Sự kiện kết thúc cũng có thể đến sau khi tua tới cuối, vì vậy xử lý kết thúc kiểm tra độ phủ trước khi gọi `finishListen`. [MDN – sự kiện ended](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/ended_event)

```tsx
run.seconds += elapsed;
// A seek past an unplayed part must not extend the continuous coverage from the start.
if (previous.position <= run.playedThrough + PLAYBACK_TOLERANCE) {
  run.playedThrough = Math.max(run.playedThrough, element.currentTime);
}
if (run.seconds >= LISTEN_SECONDS) finishListen();
```

`features/listening/client/completion-sync.ts` dùng lại hàng đợi gửi lượt nghe trên trình duyệt. Hàng đợi giữ mã lần phát khi gửi lại và giữ được hai lần nghe lại của cùng một chương. `features/accounts/client/device-identity.ts` dùng mã này khi nhập hàng đợi cũ vào vùng lưu của thiết bị.

## Cơ sở dữ liệu và API

`drizzle/0018_listening_playbacks.sql` và `db/schema.ts` mở rộng khóa chính của `listening_completions` từ `(listener, chapter_id)` thành `(listener, chapter_id, playback_id)`. Migration giữ các bản ghi cũ với mã rỗng và tính lại tổng từ lịch sử đã lưu. Cuộc gọi từ trình duyệt phiên bản cũ vẫn dùng được mã rỗng và chỉ ghi một bản ghi cho mỗi người nghe và chương.

```sql
CREATE UNIQUE INDEX completion_playback ON listening_completions(playback_id) WHERE playback_id <> '';
```

`features/listening/server/listening-completions.ts` kiểm tra chương thuộc truyện công khai và đã có audio. Ghi nhận và cập nhật tổng trong cùng một `db.batch`. Khóa duy nhất xử lý việc gửi trùng, kể cả khi một lượt đang gửi lại sau đăng nhập. Trước đây tổng dùng `COUNT(DISTINCT p.listener)`. Nay tổng đếm số bản ghi của các chương đã xuất bản.

```ts
export const novelListeningCountSql = `(SELECT COUNT(*) FROM listening_completions p JOIN chapters c ON c.id=p.chapter_id
  WHERE c.novel_id=novels.id AND json_extract(c.data,'$.status')='PUBLISHED')`;
```

- `features/admin/server/admin-chapters.ts` và `db/compact-data.ts` dùng cùng cách đếm khi tính lại dữ liệu truyện.
- `features/accounts/server/auth.ts` chuyển các lần phát của khách sang tài khoản và gộp bản ghi cũ trùng chương trước khi tính tổng.
- `app/privacy/page.tsx` cập nhật điều kiện lưu lượt nghe. Chỉ số **người nghe** trong bảng xếp hạng vẫn đếm số người riêng biệt.

## Review và giới hạn

- Dùng trình phát, hàng đợi và bảng hiện có. Bổ sung một mã lần phát để vừa tính được nghe lại vừa xử lý gửi trùng. Cách đếm tổng dùng chung một biểu thức SQL ở các luồng cập nhật dữ liệu.
- Review phát hiện hai chỗ có thể tính sai nếu chỉ đổi bộ đếm. Hàng đợi cũ gộp lần phát theo chương. Luồng cập nhật chương và gộp khách vào tài khoản vẫn có thể tính lại tổng theo số người. Các chỗ này đã được cập nhật.
- Khi audio chờ tải, trình phát lấy mẫu cuối của đoạn vừa phát rồi dừng đo. Chương nghe trọn vẫn có thể được ghi nhận nếu mạng từng chậm giữa chừng.
- Dữ liệu cũ chỉ có tối đa một bản ghi cho mỗi cặp người nghe và chương. Những lần nghe lại trước đây không có bản ghi riêng nên không thể khôi phục.
- Điều kiện nghe đủ thời gian được đo ở trình duyệt. Kiểm thử phát và tạo lượt nghe sử dụng dữ liệu local.

## Kiểm thử

- `npm run typecheck` và `npm run lint` thành công.
- `npm test` đạt 420/420 ca. Có kiểm thử migration giữ bản ghi cũ, 10 chương của cùng tài khoản, lần nghe lại, gửi đồng thời và gửi lại sau khi đổi danh tính.
- Playwright trên Chromium desktop và viewport mobile đạt 12/12 ca ở các nhóm `E-LISTEN`, `E-PLAYER` và `E-HISTORY`. Có phát MP3 thật để kiểm tra hết chương ngắn, phát lại và khôi phục ở vị trí đã lưu. Ca mốc 180 giây dùng sự kiện audio mô phỏng để kiểm tra tốc độ, tua và tạm dừng.
- Gitleaks 8.30.1 hoàn tất quét mã và lịch sử Git. Sites build thành công, có migration 0018 trong gói build.

## Phát hành

Bản thay đổi dành cho Site công khai của Ghiền Audio qua kho nguồn nội bộ Sites. Lịch cập nhật GitHub của dự án vẫn là lịch hằng tuần.
