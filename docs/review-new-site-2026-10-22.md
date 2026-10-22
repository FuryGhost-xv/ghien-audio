# Ghiền Audio mới — báo cáo mã nguồn ngày 22/10/2026

## Phạm vi

Tạo Site riêng từ mã nguồn hiện có, với database và kho tệp mới. Không chuyển truyện, chương, ảnh bìa, audio, tài khoản, lượt theo dõi hay thông tin bí mật từ bản thử nghiệm. Bản cũ được giữ nguyên. Không cập nhật GitHub trong lượt này; kho nguồn nội bộ Sites phục vụ triển khai riêng.

## 1. Tách định danh Site và storage

Tệp `.openai/hosting.json` hiện tại:

```json
{
  "d1": "DB",
  "r2": "BUCKET",
  "project_id": "appgprj_6ad9b1fa20a8819194dda408d0643cf7"
}
```

Giữ tên binding để mã đọc database/tệp hoạt động như cũ; đổi project ID để triển khai vào Site mới. Chỉ mang schema trong `drizzle/`, không mang bản sao database hoặc dữ liệu R2. Các migration đã được chạy thử trên database local trống và không chứa câu lệnh INSERT/REPLACE nạp dữ liệu mẫu.

## 2. Xóa đường nạp dữ liệu thử nghiệm

Trong `features/admin/server/admin.ts`, đã bỏ đoạn sau:

```ts
import { importPreviewNovels, restorePreviewNovels } from './preview-import';
```

Và nhánh xử lý cũ:

```ts
if(path==='admin/preview-import'&&request.method==='POST'){const input=z.object({action:z.enum(['import','restore'])}).strict().parse(raw);return input.action==='import'?importPreviewNovels(db,user.id):restorePreviewNovels(db,user.id);}
```

Luồng còn lại tiếp tục xác thực quyền quản trị rồi chuyển đến tính năng thực tế:

```ts
const user=await requireAdmin(db);
if(!['GET','POST'].includes(request.method))throw new AuthError('Phương thức không được hỗ trợ.',405);
if(request.method==='POST')requireSameOrigin(request);
if(path==='admin/chapter-reports')return adminChapterReports(db,request,raw);
```

Đã xóa `features/admin/data/preview-novels.ts`, `features/admin/server/preview-import.ts`, `scripts/test-preview-import.mjs`; bỏ hàm `addPreview` và khu vực “Bộ truyện xem trước” trong `features/admin/components/admin.tsx`. Hai test chỉ dành cho chức năng nhập mẫu cũng được bỏ. Không thêm công tắc hoặc tầng tương thích vì Site mới không cần chức năng này.

## 3. Cache và cấu hình môi trường

Trong `features/catalog/server/home-snapshot-cache.ts`, origin khóa cache chuyển từ domain bản thử nghiệm sang domain mới:

```ts
const key = new Request(`https://ghien-audio-moi.fuzzygrape17.chatgpt.site/_internal/public-home-v1/${hosting.project_id}`);
```

Cache vẫn chứa project ID và giữ TTL 5 giây. Đây là thay đổi cấu hình cách ly Site, không phải cải tiến hiệu năng đã đo. Không thay logic đọc dữ liệu hay quyền truy cập.

`.env.example` chỉ giữ tên cấu hình và giá trị trống cho bí mật:

```dotenv
MAIL_PROVIDER=apps-script
MAIL_GATEWAY_URL=
MAIL_GATEWAY_SECRET=
PUBLIC_SITE_URL=https://ghien-audio-moi.fuzzygrape17.chatgpt.site
SMTP2GO_API_KEY=
MAIL_FROM=
```

Không sao chép bí mật của Site cũ. Cần cấu hình email riêng và đăng ký/cấp quyền tài khoản quản trị mới; không tự biến người đăng ký đầu tiên thành quản trị viên.

## 4. Dọn tham chiếu và dữ liệu đóng gói

Không mang `public/covers/`, dữ liệu runtime, `.git`, bộ nhớ local, tệp env thật, tài liệu lịch sử và metadata triển khai cũ sang dự án mới. Fixture E2E trong `scripts/prepare-e2e.mjs` dùng `/favicon.svg` thay cho ảnh truyện cũ. `vitest.config.ts` bỏ coverage exclusion của module preview đã xóa:

```ts
exclude: ['lib/*.d.ts', 'lib/connectors.ts', 'lib/connector-context.ts'],
```

Không đổi dependency hoặc định dạng lại toàn bộ mã nguồn. Những thay đổi chính là xóa tính năng nạp mẫu và tách cấu hình Site.

## Kiểm chứng và tự review

- TypeScript `tsc --noEmit`: đạt.
- Vitest: 17 tệp, 155 test đạt (hai test của chức năng preview đã xóa).
- Build bằng helper Sites: đạt, tạo Worker và client assets.
- Migration trên D1 local trống: đạt, server local khởi động thành công.
- Tự review các đoạn thay đổi: không thấy lỗi chặn triển khai; đường nhập dữ liệu mẫu đã bị loại khỏi UI và server. Đây là tự review, không phải review độc lập.
- Chưa kiểm chứng giao diện bằng trình duyệt: hệ thống duyệt tự động từ chối mở preview vì hết hạn mức. Không chạy E2E hay tuyên bố đã kiểm tra trực quan.
- Chưa đo tốc độ tải production hoặc kiểm thử email thật. Site trống cần nội dung và tài khoản quản trị mới để sử dụng đầy đủ.

Kết quả triển khai production được báo riêng theo phản hồi của Sites; báo cáo này không tự khẳng định đã triển khai thành công.
