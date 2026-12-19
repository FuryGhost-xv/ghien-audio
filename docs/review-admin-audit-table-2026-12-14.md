# Làm lại lịch sử chỉnh sửa

Ngày 14/12/2026 · Ghiền Audio mới

Trong **Quản trị → Lịch sử chỉnh sửa**, quản trị viên xem được người dùng, giờ Việt Nam, đối tượng thao tác, hành động, tham chiếu, mô tả và IP. Có thể mở mô tả để xem giá trị trước và sau, tìm theo tên hoặc mã của người dùng, tham chiếu hoặc IP, rồi kết hợp với ngày, đối tượng và hành động. Kết quả có 25 dòng mỗi trang. Trên điện thoại, bảng cuộn ngang trong khung.

## Giao diện và luồng đọc

`features/admin/components/admin.tsx` trước đây dựng danh sách từ phản hồi tổng quan.

```tsx
data.audit.map((a,i) => <li key={a.createdAt+i}>…</li>)
```

Tab hiện dùng `AdminAudit` trong `features/admin/components/admin-audit.tsx`. Các lựa chọn trong biểu mẫu chỉ được áp dụng khi bấm **Lọc**.

```tsx
const [draft, setDraft] = useState(emptyFilters);
const [search, setSearch] = useState({ ...emptyFilters, page: 1 });
const params = new URLSearchParams({ ...search, page: String(search.page) });
const { data, error, loading, reload } = useResource<AuditPage>('/api/admin/audit?' + params);
```

`features/admin/server/admin.ts` dùng kiểm tra quyền quản trị hiện có cho endpoint mới. `features/admin/server/audit.ts` lọc tại D1, đếm tổng và lấy một trang bằng:

```sql
ORDER BY a.created_at DESC,a.id DESC LIMIT ? OFFSET ?
```

Lọc ngày dùng khoảng từ 00:00 ngày được chọn đến trước 00:00 ngày kế tiếp theo UTC+7. Bộ lọc văn bản tìm trong tên người thao tác, tên tài khoản đích, tên truyện hoặc chương, mã và IP. Các điều kiện đều dùng giá trị đã kiểm tra hoặc tham số bind. Khi không tìm từ khóa, truy vấn đếm chỉ cần bảng nhật ký. API nhật ký có `Cache-Control: private, no-store`. Phản hồi tổng quan vẫn giữ danh sách cũ để tương thích với tab đang mở từ bản trước.

`features/admin/audit-types.ts` dùng chung nhãn hành động và loại đối tượng cho API và biểu mẫu. `app/globals.css` dùng lại màu và thành phần quản trị của web. Mỗi mô tả dùng `details` có sẵn của trình duyệt.

## Dữ liệu được ghi

`drizzle/0017_admin_audit_context.sql` và `db/schema.ts` thêm hai cột có thể để trống vào bảng hiện tại.

```sql
ALTER TABLE admin_audit ADD COLUMN actor_name TEXT;
ALTER TABLE admin_audit ADD COLUMN ip_address TEXT;
```

Trước đây từng chức năng tự thêm dòng vào nhật ký. `server/admin-audit.ts` dùng chung một câu ghi, lưu ảnh chụp tên người thao tác cùng IP hợp lệ từ header Cloudflare.

```ts
const address = request?.headers.get('cf-connecting-ip')?.trim() ?? '';
return db.prepare(`INSERT INTO admin_audit(id,actor,action,target,details,created_at,actor_name,ip_address)
  SELECT ?,?,?,?,?,?,(SELECT name FROM users WHERE id=?),? WHERE changes()=1`)
  .bind(crypto.randomUUID(),actor,action,target,JSON.stringify(details),at,actor,isIP(address) ? address : null);
```

Các thao tác đã có nhật ký giữ nguyên batch D1 của chúng. Câu ghi chỉ chạy khi câu đứng ngay trước đã cập nhật một dòng. Lỗi ghi nhật ký làm batch thất bại cùng thao tác đang lưu.

| Tệp | Thay đổi |
| --- | --- |
| `features/admin/server/admin.ts` | Ghi khi thêm, sửa, bỏ vào thùng rác hoặc khôi phục truyện, thiết lập và cấp quyền quản trị |
| `features/admin/server/admin-users.ts` | Ghi vai trò trước và sau |
| `features/admin/server/admin-covers.ts` | Ghi ảnh đại diện và ảnh bìa trước và sau |
| `features/admin/server/admin-chapters.ts` | Ghi tên, số chương, giọng và mã audio trước và sau để nhận ra lần thay tệp |
| `features/catalog/server/home-config.ts` | Đọc cấu hình trang chủ trước lần lưu và ghi chênh lệch |
| `features/contact/server/contact-settings.ts` | Ghi điện thoại và liên kết trước và sau |
| `features/chapter-reports/server/reports.ts` | Thêm nhật ký khi quản trị viên xử lý hoặc mở lại báo lỗi, kèm chương và vị trí báo lỗi |
| `features/publishing/server/routes.ts` | Chuyển request qua hai thao tác hiện đã có nhật ký của hệ thống đồng bộ |
| `app/privacy/page.tsx` | Bổ sung thông tin về dữ liệu và quyền xem nhật ký quản trị |

```mermaid
flowchart TD
    A["Quản trị viên hoặc cộng tác viên lưu thay đổi"] --> B["API kiểm tra quyền và dữ liệu"]
    B --> C["D1 lưu thay đổi và nhật ký trong cùng batch"]
    D["Quản trị viên mở tab hoặc bấm Lọc"] --> E["API xác minh quyền quản trị viên"]
    E --> F["D1 lọc và trả một trang"]
    C --> F
    F --> G["Hiển thị tham chiếu và mô tả trước, sau"]
```

## Review và giới hạn

- Cấu hình trang chủ gộp đọc giá trị trước đó vào câu kiểm tra danh sách truyện để giữ một lần đọc trước batch khi cấu hình có danh sách.
- Bảng, bộ lọc, kiểm tra quyền và phân trang dùng lại thành phần sẵn có. Không thêm bảng, thư viện, biến môi trường hay dịch vụ ngoài.
- IP cũ không có dữ liệu nên hiện **—**. Bản ghi cũ chỉ hiện chi tiết mà bản trước đã lưu. Tên người thực hiện cũ được tra từ tài khoản hiện tại nếu còn.
- Nhật ký phản ánh các thao tác nêu trên. Tiến độ nghe, lượt thích và các yêu cầu công khai của người nghe không được gom vào bảng này.
- Tự review diff trong checkout. Không có review độc lập.

## Kiểm thử

- `npm run typecheck` đạt.
- `npm run lint` đạt. `npm run security:secrets` không phát hiện khóa trong mã nguồn hoặc lịch sử đã quét.
- `npm test` đạt 418 kiểm thử. Các case mới kiểm tra phân quyền, lọc kết hợp, biên ngày UTC+7, phân trang, dữ liệu cũ, IP hợp lệ và không hợp lệ, đổi vai trò và xử lý báo lỗi.
- Build Sites thành công và gói build chứa migration 0017.
- `npx playwright test tests/e2e/admin-audit.spec.ts --project=desktop --project=mobile` đạt 2/2. Hai lượt kiểm tra tạo truyện qua giao diện trong QA cục bộ, mở mô tả, lọc và đặt lại. Lần thử đầu dùng Playwright request trực tiếp và không gửi được phiên đăng nhập ở localhost. Kịch bản cuối dùng luồng tạo truyện của giao diện.

## Triển khai

Bản thay đổi được chuẩn bị cho Sites của Ghiền Audio mới. Phần cập nhật GitHub theo lịch là công việc riêng.
