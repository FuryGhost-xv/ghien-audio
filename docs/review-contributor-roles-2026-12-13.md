# Ghiền Audio · Vai trò cộng tác viên và quản lý tài khoản

## Phân quyền

| Thao tác | Thành viên | Cộng tác viên | Quản trị viên |
| --- | --- | --- | --- |
| Nghe truyện đã công khai | Có | Có | Có |
| Dịch và lồng giọng độc lập | | Có | Có |
| Tạo truyện, đăng và sửa chương | | Truyện của mình | Toàn bộ |
| Mở chỉnh sửa truyện, nghe trước audio và đổi ảnh | | Truyện của mình | Toàn bộ |
| Xóa truyện vào thùng rác, khôi phục truyện | | | Có |
| Quản lý tài khoản, đổi vai trò | | | Có |
| Trang chủ, liên hệ, báo lỗi, lịch sử chỉnh sửa và bản sản xuất cũ | | | Có |

Quản trị viên tìm người dùng trong tab **Quản lý tài khoản**, bấm **Đổi vai trò**, chọn **Cộng tác viên** và lưu. Khi người đó mở khu cộng tác viên, giao diện chỉ có **Truyện của tôi** và **Dịch & lồng giọng**. Việc hạ quyền được áp dụng từ yêu cầu API kế tiếp. Tài khoản hiện tại giữ nguyên vai trò cho đến khi quản trị viên đổi.

## Luồng quyền

```mermaid
flowchart TD
    A["Mở khu làm việc"] --> B["Đọc vai trò từ tài khoản trên máy chủ"]
    B -->|Thành viên| C["Từ chối truy cập"]
    B -->|Cộng tác viên| D["Truyện của tôi và Dịch & lồng giọng"]
    D --> E{"Truyện thuộc tài khoản này?"}
    E -->|Có| F["Xem quản lý, đăng hoặc sửa"]
    E -->|Không| G["Từ chối truy cập"]
    B -->|Quản trị viên| H["Quản lý toàn bộ truyện và tài khoản"]
    H --> I["Đổi vai trò hoặc xóa và khôi phục truyện"]
```

## Đoạn code chính

Trước đây, toàn bộ khu quản trị dùng `requireAdmin(db)` ngay khi nhận yêu cầu. Bây giờ `features/admin/server/access.ts` phân biệt quyền vào khu làm việc với quyền quản lý một truyện.

```ts
const novel = await db.prepare(`SELECT data,visible,revision FROM novels
  WHERE id=? AND deleted_at IS NULL AND (?='ADMIN' OR owner_id=?)`)
  .bind(novelId, user.role, user.id).first<{ data: string; visible: number; revision: number }>();
```

API đọc người thực hiện từ phiên đăng nhập và dùng ID đó khi tạo truyện. API không nhận ID chủ truyện từ biểu mẫu. Cùng một kiểm tra quyền áp dụng cho thông tin truyện, danh sách chương, upload audio, nghe trước audio và đọc hoặc đổi ảnh trong quản trị.

```ts
db.prepare('INSERT INTO novels(id,data,visible,revision,owner_id) VALUES(?,?,0,0,?)')
  .bind(id,JSON.stringify(data),user.id)
```

Trong `features/admin/server/admin-users.ts`, cập nhật vai trò dùng vai trò đã thấy trong form để phát hiện thay đổi đồng thời. Batch ghi thao tác vào lịch sử và chỉ cho hạ quyền quản trị viên nếu còn quản trị viên khác.

```sql
UPDATE users SET role=? WHERE id=? AND role=? AND role<>?
  AND EXISTS (SELECT 1 FROM users WHERE id=? AND role='ADMIN')
  AND (role<>'ADMIN' OR EXISTS (SELECT 1 FROM users WHERE id<>? AND role='ADMIN'))
```

Xóa truyện trong khu quản trị đặt `visible=0` và ghi `deleted_at`. Truyện rời danh sách thường, nằm trong bộ lọc **Thùng rác**. Khôi phục đưa truyện về trạng thái ẩn để quản trị viên quyết định lúc công khai lại. Chương, audio, phản ánh và dữ liệu liên quan còn trong thùng rác.

## Tệp thay đổi

| Tệp | Vai trò |
| --- | --- |
| `features/admin/components/admin.tsx` | Hiện khu làm việc theo vai trò, thao tác xóa và khôi phục của quản trị viên. |
| `features/admin/components/admin-accounts.tsx`, `app/globals.css` | Danh sách, tìm tài khoản, phân trang và biểu mẫu sửa vai trò. |
| `features/admin/server/admin.ts`, `admin-users.ts`, `access.ts` | Kiểm tra phiên và vai trò, lọc truyện theo chủ sở hữu, ghi nhật ký, thùng rác và cấp quyền. |
| `features/admin/server/routes.ts`, `admin-chapters.ts` | Bao phủ API chương, nghe trước, upload audio và ảnh. |
| `features/accounts/types.ts`, `server/auth.ts`, `components/account-menu.tsx`, `components/profile.tsx` | Kiểu vai trò, đọc vai trò từ phiên, tên vai trò và lối vào khu cộng tác viên. |
| `features/production/server/routes.ts` | Mở xưởng độc lập cho cộng tác viên. Bản dịch và audio cũ gắn với truyện vẫn thuộc khu quản trị. |
| `features/publishing/server/routes.ts` | Từ chối đồng bộ truyện trong thùng rác và giữ truyện do web quản lý khỏi lệnh xóa của publisher. |
| `db/schema.ts`, `drizzle/0016_novel_ownership_and_trash.sql` | Hai cột nullable và chỉ mục chủ sở hữu. Không thêm bảng, dependency, biến môi trường hay dịch vụ. |
| `tests/api/contributor.test.ts`, `tests/e2e/contributor-workspace.spec.ts` | Kiểm tra giới hạn quyền tại API và thao tác đổi vai trò trên trình duyệt QA. |

## Rà soát và giới hạn

Chủ truyện cũ được điền một lần từ lịch sử `novel.create` khi cộng tác viên mở khu làm việc lần đầu. Chỉ dùng lịch sử có tài khoản còn tồn tại. Truyện nhập hoặc tạo trước khi có lịch sử xác thực do quản trị viên quản lý. Việc sửa quyền không chuyển chủ truyện sang người chỉnh sửa gần nhất.

Lần chạy đầu phát hiện kiểm tra quyền ảnh đã đổi phản hồi của ID sai định dạng và phần điền chủ truyện làm phát sinh truy vấn khi đọc trang công khai. Xác thực UUID đã được đưa vào trước truy vấn quyền. Việc điền chủ truyện chuyển vào luồng riêng của cộng tác viên, để trang công khai và dashboard quản trị giữ đường đọc cũ.

Nguồn ban đầu là Sites v45 tại `3848279719f8357652fce1965e39c5077ed5b035`. Bài thử dùng tài khoản và truyện QA trên máy. Không đổi vai trò hoặc xóa truyện thật khi triển khai.

Kết quả kiểm tra cuối: `npm test` đạt 414/414, `npm run typecheck`, `npm run lint`, `git diff --check`, `npm run security:secrets` và build đều đạt. Playwright chạy `tests/e2e/contributor-workspace.spec.ts --project=desktop` đạt 1/1. Bài trình duyệt dùng quản trị viên QA để cấp vai trò và tài khoản khác để mở xưởng, tạo truyện và xác nhận hai tab được phép.
