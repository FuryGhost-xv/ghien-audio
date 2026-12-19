# Cập nhật GitHub Ghiền Audio ngày 19/12/2026

Đồng bộ mã của Site 59 `ce15eba0dc79af7890ef7de8a36a235714734871` lên `FuryGhost-xv/ghien-audio`, nhánh `codex/ghien-audio-current`. Mốc GitHub trước lần này là `52e36c2177e5d10bd9e214a6faf99604b90252df` (Site 16, ngày 20/11). Hai lịch sử có tổ tiên chung `09115f82c45db9b36b204e867a0079bfbbe0af6d`. Commit đồng bộ nối trực tiếp vào đầu nhánh GitHub để giữ lịch sử nhánh và README riêng của GitHub.

## Lượt nghe và lịch sử

Trước đây API lưu tối đa một bản ghi cho mỗi cặp người nghe và chương. Tổng trên truyện dùng `COUNT(DISTINCT p.listener)`. Trình phát hiện dùng mã riêng cho mỗi lần nghe, khôi phục lại mã và tiến độ khi nghe tiếp. Mốc 120 giây đo theo vị trí đã phát trong audio. Nghe trọn chương cũng đủ điều kiện. [Trình phát](../features/listening/components/player-context.tsx) · [Luồng lưu và khôi phục](review-resume-listening-count-2026-12-16.md)

```tsx
const contentSeconds = element.currentTime - previousPosition;
if (!Number.isFinite(contentSeconds) || contentSeconds <= 0) return;
run.seconds += contentSeconds;
```

Ví dụ 30 giây ở 2× tích lũy 60 giây nội dung. Khi mở lại và nghe thêm 60 giây ở 1×, API nhận cùng mã khi bộ đếm đạt 120 giây. Đoạn tua qua đóng góp 0 giây. Lịch sử cục bộ giữ tối đa 20 chương và có nút xóa từng mục. Menu tài khoản có nút đăng xuất. [Trạng thái lần nghe](../features/listening/types.ts) · [Hàng đợi](../features/listening/client/completion-sync.ts) · [Lịch sử](../features/listening/components/history.tsx) · [Menu tài khoản](../features/accounts/components/account-menu.tsx)

Migration giữ dữ liệu cũ với mã rỗng rồi đổi khóa chính thành `(listener, chapter_id, playback_id)`. Mã của các lần nghe mới có khóa duy nhất. API ghi bản ghi và tính lại tổng trong cùng batch. Hai yêu cầu cùng mã giữ một bản ghi, còn hai lần phát đủ điều kiện với hai mã riêng có thể được tính riêng. Dữ liệu lịch sử chỉ có thể tính lại từ những bản ghi đã tồn tại. [Migration 0018](../drizzle/0018_listening_playbacks.sql) · [API tính tổng](../features/listening/server/listening-completions.ts)

```sql
CREATE UNIQUE INDEX completion_playback ON listening_completions(playback_id) WHERE playback_id <> '';
```

## Quản trị truyện, ảnh và giọng đọc

Quyền quản trị trước đây chủ yếu kiểm tra ADMIN. Luồng hiện tại cấp quyền CONTRIBUTOR cho truyện thuộc người dùng đó. Các thao tác quản lý vai trò, nhật ký và thùng rác có kiểm tra quyền riêng ở server. Migration 0016 thêm dữ liệu chủ sở hữu và trạng thái xóa. Migration 0017 thêm ngữ cảnh thao tác nhật ký. [Quyền quản trị](../features/admin/server/access.ts) · [Quản lý tài khoản](../features/admin/server/admin-users.ts) · [Nhật ký](../features/admin/server/audit.ts) · [Migration 0016](../drizzle/0016_novel_ownership_and_trash.sql) · [Migration 0017](../drizzle/0017_admin_audit_context.sql)

```ts
const novel = await db.prepare(`SELECT data,visible,revision FROM novels
    WHERE id=? AND deleted_at IS NULL AND (?='ADMIN' OR owner_id=?)`)
    .bind(novelId, user.role, user.id).first<{ data: string; visible: number; revision: number }>();
```

Ảnh dọc và ảnh nền ngang được lưu riêng. Khi chỉnh ảnh hoặc metadata, SQL thay trường cần sửa bằng `json_set` trên hàng hiện hành, tránh ghi đè bộ đếm vừa cập nhật. Chương hỗ trợ nhiều giọng, mỗi giọng có tên và tệp riêng. Người nghe chọn giọng và báo lỗi từ trình phát. [Cập nhật ảnh](../features/admin/server/admin-covers.ts) · [Quản lý chương](../features/admin/server/admin-chapters.ts) · [Trình sửa chương](../features/admin/components/admin-novel-editor.tsx) · [Điều khiển phát](../features/listening/components/player.tsx) · [Báo lỗi](../features/chapter-reports/server/reports.ts)

## Tìm truyện, trang công khai và nội dung

- Form lọc giữ lựa chọn đang chỉnh đến khi bấm **Lọc truyện**. Tuyến tìm kiếm dùng chung hàm chuẩn hóa và xếp kết quả theo độ khớp. Trang chủ tải dữ liệu từ server, có ảnh bìa riêng và nguồn dữ liệu chương sắp ra mắt. [Form lọc](../features/catalog/components/catalog-filter-form.tsx) · [Quy tắc lọc](../features/catalog/domain/catalog-filters.ts) · [Trang chủ](../app/page.tsx) · [Dữ liệu Thư Viện Sau Nửa Đêm](../db/backfill-night-library.ts)
- Footer có liên hệ, hỗ trợ, bảo mật và điều khoản. Liên hệ được chỉnh qua quản trị. Nút theo dõi dùng trạng thái theo tài khoản và danh sách theo dõi đọc từ D1. [Footer](../components/site-footer.tsx) · [Liên hệ](../features/contact/server/contact-settings.ts) · [Thư viện và theo dõi](../features/library/server/routes.ts)
- Xưởng dịch và tạo audio xử lý độc lập theo từng bản nháp người dùng. Bản nháp lưu IndexedDB qua transaction dưới `viewerId`. Worker mã hóa MP3 có sẵn tại trình duyệt để nghe hoặc tải. Luồng đăng chương sử dụng D1/R2 riêng. So với bản cũ, các thao tác tạo mới, lồng tiếng và phát hành gắn trực tiếp với truyện chuyển sang luồng độc lập. [API xưởng](../features/production/server/routes.ts) · [Bản nháp](../features/production/client/local-draft.ts) · [Tải MP3](../features/production/components/audio-output.tsx) · [Worker MP3](../features/production/client/mp3.worker.ts)

```ts
const transaction = db.transaction('drafts', 'readwrite');
transaction.oncomplete = () => resolve();
transaction.onabort = () => reject(new Error('Không lưu được trên trình duyệt. Kiểm tra dung lượng và quyền lưu trữ; tải audio đang có về trước khi đóng trang.'));
transaction.objectStore('drafts').put(draft, viewerId);
```

- Khôi phục mật khẩu có cấu hình gateway email phía server và giới hạn yêu cầu. Mã đồng bộ hiện có mẫu cấu hình và script gateway, còn giá trị môi trường nằm ở nơi triển khai. [Khôi phục mật khẩu](../features/accounts/server/password-reset.ts) · [Cấu hình email](../features/accounts/server/mail-configuration.ts) · [Apps Script](../integrations/apps-script/Code.gs) · [Biến cấu hình mẫu](../.env.example)

## Rà soát và kiểm thử

Hai bài E2E tải MP3 còn chọn ô tải tệp của giao diện một giọng. Bài kiểm thử giờ mở **Thêm giọng đọc**, điền tên rồi mới gắn file và xuất bản như thao tác thực tế. Hai bài vẫn kiểm tra chương đã xuất bản và audio có thể phát hoặc tải lại. Phần sửa này chỉ nằm trong test GitHub. [Ca quản trị chương](../tests/e2e/full-coverage.spec.ts) · [Ca tải MP3 từ xưởng](../tests/e2e/production-local.spec.ts)

```ts
const voices = editor.getByRole('region', { name: 'Giọng đọc', exact: true });
await voices.getByRole('button', { name: 'Thêm giọng đọc', exact: true }).click();
await voices.getByLabel('Tên giọng đọc', { exact: true }).fill('Giọng kiểm thử');
```

| Kiểm tra | Kết quả |
| --- | --- |
| `npm run typecheck`, `npm run lint`, `npm run build` | Đạt. Gói Worker có migration 0018. |
| `npm run test:coverage` | 420/420 ca, 30 tệp. Coverage dòng 96,72%, nhánh 87,43%. |
| Desktop, chức năng web | 31 đạt, 2 bỏ qua theo điều kiện thiết bị. |
| Desktop, xưởng nội dung | 9 đạt. |
| Mobile, chức năng web | 29 đạt, 4 bỏ qua theo điều kiện thiết bị. |
| Mobile, xưởng nội dung | 9 đạt. |
| Gitleaks 8.30.1 | Quét snapshot và lịch sử nhánh, không phát hiện secret. |
| `git diff --cached --check` | Đạt trong tệp dự án. Whitespace trong văn bản giấy phép upstream được giữ nguyên. |

Lần đầu chạy cùng một database QA gây lỗi 429 khi quá nhiều bài dùng tài khoản quản trị mẫu và khi đăng ký nối tiếp. Lần xác nhận cuối chạy bốn nhóm với database QA mới cho từng nhóm. Chính sách giới hạn của ứng dụng vẫn được áp dụng. Hai mẫu lệnh đã chạy cho mỗi `--project desktop` và `--project mobile` được ghi bên dưới.

```powershell
npx.cmd --no-install playwright test --project desktop --grep-invert '^E-LOCAL' --reporter=list
npx.cmd --no-install playwright test tests/e2e/production-local.spec.ts --project desktop --reporter=list
```

Tổng E2E cuối là **78 đạt, 6 bỏ qua theo thiết bị, 0 thất bại** trên bản chuẩn bị đưa lên GitHub.

## Phạm vi đồng bộ

Ứng dụng và tài nguyên nguồn lấy theo bản Site 59. Bản GitHub bổ sung hai cập nhật kiểm thử nêu trên, bản đồ mã nguồn đã đối chiếu và báo cáo lượt nghe có các sơ đồ mới. Báo cáo cũ ngày 20/11 và README của nhánh GitHub được giữ. Địa chỉ email cá nhân trong một ghi chép được ẩn. Tệp giấy phép bên thứ ba giữ nguyên byte theo nguồn.

Migrations mới thuộc mã nguồn của Site. Bản đồng bộ này không thực thi migration lên dữ liệu live. Các ca QA chạy trên dữ liệu giả cục bộ. API dịch/giọng và mail được kiểm bằng fixture hoặc mock, nên kết quả không xác nhận quota hay chất lượng nhà cung cấp trên production. Bản đồng bộ chỉ ghi lên nhánh đã yêu cầu. Hạ tầng Site và Cloudflare là bước riêng.
