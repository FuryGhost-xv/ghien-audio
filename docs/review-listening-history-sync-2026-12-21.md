# Đồng bộ lịch sử nghe giữa các thiết bị

## Hành vi

Khách tiếp tục dùng lịch sử của trình duyệt. Tài khoản có một danh sách chung tối đa 20 chương. Website giữ bản lưu trên máy để mở nhanh và gửi lại tiến độ khi kết nối trở lại.

Khi phát, trình phát ghi vị trí, giọng đang nghe, thời lượng nội dung đã nghe và mã lần phát. Thiết bị khác đọc bản lưu mới nhất khi mở website, mở khu vực nghe, quay lại tab hoặc bấm nghe tiếp từ lịch sử. Hai thiết bị tiếp tục cùng một lần phát sẽ dùng chung mã. Một lần phát mới từ đầu có mã riêng.

## Mã và vị trí

| Tệp | Công dụng |
| --- | --- |
| [0024_listening_progress.sql](../drizzle/0024_listening_progress.sql), [schema.ts](../db/schema.ts) | Thêm bảng theo cặp tài khoản và chương. Chỉ mục hỗ trợ lấy và giữ 20 chương gần nhất. |
| [routes.ts](../features/listening/server/routes.ts), [progress.ts](../features/listening/server/progress.ts) | Đọc, lưu và xóa lịch sử bằng phiên tài khoản. Chỉ nhận chương công khai có audio hợp lệ. Trả metadata truyện, chương và giọng đã phát để giao diện hiển thị. |
| [progress-sync.ts](../features/listening/client/progress-sync.ts), [player-context.tsx](../features/listening/components/player-context.tsx) | Ghi bản lưu cục bộ, gửi mục chờ đồng bộ, khôi phục mã và vị trí khi phát tiếp. Giữ ngăn lưu của từng tài khoản trên trình duyệt. |
| [listening.tsx](../features/listening/components/listening.tsx), [history.tsx](../features/listening/components/history.tsx) | Đọc lại dữ liệu tài khoản trước khi nghe tiếp từ lịch sử. Chờ kết quả xóa từ server và hiển thị lỗi nếu thao tác thất bại. |
| [account.tsx](../features/accounts/components/account.tsx), [shell.tsx](../components/shell.tsx) | Dùng phiên đăng nhập đang có. Gửi lịch sử khách vào tài khoản khi người dùng chọn nhập. |
| [api.ts](../server/api.ts), [health.ts](../server/health.ts), [compact-data.ts](../db/compact-data.ts) | Xử lý lưu tiến độ như một thao tác riêng tư. Kiểm tra bảng mới ở healthcheck và cập nhật thông tin nơi lưu tiến độ. |

Trước đây, hàm `save` chỉ ghi lịch sử bằng `localStorage.setItem`. Sau thay đổi, hàm giữ bản lưu tại chỗ và gửi phần cần thiết vào hàng đợi tài khoản.

```ts
writeLocalProgress([entry, ...otherChapters]);
if (!upload && owner) return;
progressChanged.current = false;
if (started) pendingHistoryChapter.current = null;
if (owner && key === `${PROGRESS_KEY}:${owner}`) {
  void syncProgress(owner, entry, started).catch(() => setSyncNote('Lịch sử nghe sẽ đồng bộ lại khi có kết nối.'));
}
```

D1 dùng khóa `(user_id, chapter_id)`. Bản đến trễ chỉ được ghi nếu mới hơn bản đang có. Cùng giao dịch D1 cắt các mục vượt giới hạn.

```sql
ON CONFLICT(user_id, chapter_id) DO UPDATE SET
  audio_key = excluded.audio_key, position_seconds = excluded.position_seconds,
  duration_seconds = excluded.duration_seconds, updated_at = excluded.updated_at,
  listening_run = excluded.listening_run
WHERE excluded.updated_at > listening_progress.updated_at
```

```sql
DELETE FROM listening_progress WHERE user_id = ? AND chapter_id IN (
  SELECT chapter_id FROM listening_progress WHERE user_id = ?
  ORDER BY updated_at DESC, chapter_id LIMIT -1 OFFSET ?
)
```

Khi đọc lịch sử, API lấy trạng thái đã tính từ bảng lượt nghe. Hai trình phát có thể cùng thử gửi một mã, nhưng chỉ mục duy nhất hiện có trong `listening_completions` giữ một lượt. Xóa lịch sử chỉ xóa tiến độ của chương.

```ts
listeningRun: run && { ...run, sent: Boolean(row.counted) },
```

## Sơ đồ

```mermaid
sequenceDiagram
  participant A as Thiết bị A
  participant API as API tài khoản
  participant D as D1
  participant B as Thiết bị B
  A->>API: Lưu vị trí, giọng và mã lần phát
  API->>D: Ghi tiến độ mới hơn và giữ 20 chương
  B->>API: Đọc lịch sử bằng cùng tài khoản
  API->>D: Đọc tiến độ và trạng thái đã tính lượt
  API-->>B: Trả vị trí và mã gốc
  B->>API: Gửi lượt cùng mã nếu vừa đủ điều kiện
  API->>D: Ghi một lượt cho mỗi mã
```

## Review và kiểm thử

- Dùng lại trình phát, phiên đăng nhập và chỉ mục chống trùng. Một bảng mới là đủ vì lịch sử có thể xóa độc lập với lượt nghe.
- Bản lưu đang nghe tiếp được sửa theo chương. Checkpoint định kỳ chỉ cập nhật mục đang tồn tại, nên một thiết bị còn giữ mục cũ không thêm lại mục đã xóa. Khi người dùng thực sự phát lại, chương có thể trở lại lịch sử.
- Khôi phục player dùng vị trí và mã từ cùng một bản lịch sử. Điều này tránh bỏ mất mã khi vị trí trong hai bản lưu ở các thời điểm khác nhau.
- Cần áp dụng migration 0024 trước khi dùng bản này với D1 của môi trường triển khai. Lịch sử đã lưu của từng trình duyệt được đưa vào tài khoản khi trình duyệt đó lần đầu mở bản mới. Các thiết bị phải gửi được tiến độ lên D1 trước khi thiết bị khác đọc được vị trí mới.

| Kiểm tra | Kết quả |
| --- | --- |
| `npm run typecheck`, `npm run lint`, `npm run build` | Đạt. ESLint ghi nhận 0 lỗi và 0 cảnh báo. |
| `npm test` | 357/357 ca trong 31 tệp. Hai ca API mới kiểm tra quyền, tiến độ đến trễ, giới hạn lịch sử, xóa và ghi cùng mã. |
| `node scripts/test-compact-database.mjs` | Đạt với 16 bảng ứng dụng, bao gồm giữ dữ liệu mẫu qua các migration. |
| Playwright trên Worker/D1 cục bộ | 12/12 ca nghe và lịch sử ở cấu hình desktop và mobile. Hai trình duyệt dùng hai phiên cùng tài khoản, xác nhận vị trí tiếp nối, cùng mã và đúng một lượt sau khi gửi lại. |
| `git diff --check` | Đạt. |

## Phát hành lên Sites

Chuẩn bị bản phát hành từ mã của Site v64 (`acdd579`). Gói Worker giữ binding `DB` và `BUCKET` của Site đang chạy. Migration 0024 tạo bảng `listening_progress` và hai chỉ mục. Các migration đã áp dụng giữ nguyên nội dung.

Trước khi triển khai, D1 có 10 truyện, 155 chương và 4 tài khoản. Kiểm tra công khai nhận phản hồi thành công từ 18 đường dẫn ảnh và 6 đường dẫn audio. Mã phát hành cùng báo cáo đi qua kho nguồn nội bộ của Sites.
