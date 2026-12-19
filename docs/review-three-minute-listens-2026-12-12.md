# Ghiền Audio · Dọn chữ trên giao diện và tính lượt nghe sau 3 phút

Ngày 12/12/2026.

## Giao diện

Menu thể loại giữ tên nhóm, tên thể loại và số truyện. Trong `features/catalog/components/header-genres.tsx`, dòng sau được xóa cùng quy tắc `.header-genres-note` trong `app/globals.css`.

```tsx
<p className="header-genres-note">56 mục theo thể loại, chủ đề và hình thức. Số bên cạnh là số truyện hiện có.</p>
```

Trang quản trị giữ ba ô thống kê cần cho việc quản lý truyện. Trong `features/admin/components/admin.tsx`, phần hiển thị rút gọn thành đoạn sau. Dòng giải thích về lưu tiến độ và ô đếm bảng dữ liệu đều được xóa khỏi giao diện. API quản trị giữ hợp đồng hiện tại.

```tsx
<div className="cloud-admin-stats"><span><strong>{data.totals.total}</strong> tổng số truyện</span><span><strong>{data.totals.visible||0}</strong> đang hiển thị</span><span><strong>{data.totals.total-(data.totals.visible||0)}</strong> đang ẩn</span></div>
```

| Tệp | Thay đổi |
| --- | --- |
| `features/listening/components/history.tsx` | Bỏ hai đoạn giải thích về thiết bị và cloud. Trạng thái trống cho biết chưa có chương trong lịch sử. |
| `features/listening/components/player.tsx` | Chỉ hiện thông báo trạng thái khi có lỗi lưu hoặc cập nhật. |
| `features/novels/components/novel-detail.tsx` | Bỏ chú thích về thời điểm tính lượt nghe. Giữ trạng thái “Audio đang được chuẩn bị” cho truyện chưa có audio. |
| `features/accounts/components/account.tsx` | Bỏ đoạn giải thích nơi lưu tiến độ và đồng bộ thư viện trong tiêu đề tài khoản. |
| `features/production/components/studio.tsx` | Bỏ chi tiết database, kho media và nơi giữ API key. Giữ cảnh báo gửi văn bản đến dịch vụ AI và hướng dẫn tải file để giữ bản làm việc. |
| `app/privacy/page.tsx`, `docs/ARCHITECTURE.md` | Cập nhật mô tả về dữ liệu lượt nghe theo quy tắc 3 phút. |

## Bộ đếm lượt nghe

Trong `features/listening/components/player-context.tsx`, trước đây trình phát gửi yêu cầu từ `onEnded`.

```tsx
const finished=current.current.track;
if(finished)void recordDeviceCompletion(finished.novel.id,finished.chapter.id).catch(()=>setSyncNote('Đã nghe xong; lượt nghe sẽ cập nhật khi có kết nối.'));
```

Sau khi sửa, trình phát lấy mẫu vị trí phát và tốc độ trong lúc audio chạy. Phần quyết định tính lượt nằm ngay tại nơi nhận sự kiện của audio.

```tsx
const elapsed = (element.currentTime - previous.position) / previous.rate;
if (!Number.isFinite(elapsed) || elapsed <= 0) return;
listenedSeconds.current += elapsed;
if (listenedSeconds.current >= LISTEN_SECONDS) {
  void recordDeviceCompletion(track.novel.id, track.chapter.id)
    .catch(() => setSyncNote('Chưa cập nhật được lượt nghe.'));
}
```

1. Khi audio bắt đầu phát, lấy vị trí và tốc độ ban đầu. Chia phần vị trí phát đã tăng cho tốc độ để tính thời gian nghe. Ví dụ, phát qua 120 giây nội dung ở 2× đóng góp 60 giây.
2. Khi tua, tạm dừng hoặc đợi tải audio, kết thúc lấy mẫu của đoạn đang phát. Khi phát tiếp, lấy mốc mới, cộng tiếp vào số giây của chương hiện tại. Đổi chương hoặc nguồn audio đặt lại bộ đếm.
3. Ở mốc 180 giây, dùng hàng đợi sẵn có trong `features/listening/client/completion-sync.ts`. API vẫn nhận sự kiện qua `/api/listening/completed`. Khi yêu cầu bị gián đoạn, cơ chế hiện có thử gửi lại lúc mở trang, quay lại tab hoặc kết nối mạng.
4. `features/listening/server/listening-completions.ts` xác minh truyện/chương và lưu theo cặp người nghe–chương. D1 ghi bằng lệnh upsert và tính tổng bằng `COUNT(DISTINCT p.listener)` trong cùng batch. Hai sự kiện từ cùng danh tính chỉ đóng góp một người nghe vào tổng của truyện. Hai danh tính khác nhau đóng góp hai người.

`onEnded` tiếp tục lưu vị trí và chuyển chương khi bật tự động. Nghe hết một lượt chương ngắn dưới 3 phút chưa đạt mốc. Thời gian đã tích lũy nằm trong phiên mở trình phát cho chương hiện tại. Tải lại trang có thể phục hồi vị trí phát nhưng bắt đầu lại thời gian tính lượt.

## Review và kiểm thử

- Dùng sự kiện gốc của audio và hai ref trong player. Việc đo thời gian không cần thêm bộ hẹn giờ, gửi tiến độ liên tục hoặc cập nhật React state mỗi lần đo.
- Dữ liệu nghe cũ tiếp tục được đọc. Tác vụ không thêm bảng, migration, biến môi trường, dependency hay dịch vụ ngoài. Quyền và kiểm tra đầu vào ở API giữ nguyên. Mốc 180 giây được áp dụng trong trình phát. API hiện tại nhận sự kiện từ client, không tự xác thực thời gian nghe.
- `npm test` đạt 410/410. Bộ API có sẵn kiểm tra gửi lại cùng danh tính, chương nháp, truyện/chương không khớp và yêu cầu khác origin.
- `npm run typecheck`, `npm run lint` và helper `build-site.mjs` thành công. `npm run security:secrets` không phát hiện dữ liệu bí mật.
- `npx playwright test tests/e2e/website.spec.ts --project=desktop --project=mobile --grep 'E-PLAYER|E-LISTEN'` đạt 4/4. Bài phát MP3 thật kiểm tra phát, dừng, tua và khôi phục vị trí sau tải lại. Bài mốc thời gian mô phỏng chuỗi sự kiện của audio, xác nhận 179 giây và sự kiện hết chương chưa gửi yêu cầu, 180 giây gửi một lần và dữ liệu QA tăng đúng một. Lần đầu mobile dùng tổng tuyệt đối trong khi desktop đã ghi một lượt vào cùng dữ liệu QA. Kiểm tra đã chuyển sang đo chênh lệch so với đầu bài và chạy lại cả hai.
- Diff cuối được rà để giữ trạng thái cần cho thao tác. Không ghi lượt nghe thử vào cơ sở dữ liệu công khai.

## Mã nguồn và phát hành

Mã nguồn dựa trên bản Sites v42, commit `9ed464304fc426261ad6e439b73e542b8ffffbd3`. Bản phát hành dùng kho nguồn nội bộ của Sites. GitHub không được cập nhật trong lần này.
