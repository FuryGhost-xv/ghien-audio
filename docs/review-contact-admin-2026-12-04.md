# Nút liên hệ và cấu hình dành cho quản trị viên — 04/12/2026

## Yêu cầu và kết quả

Làm liên hệ như ảnh mẫu: nút điện thoại màu đỏ, Zalo màu xanh, hình tròn. Chỉ quản trị viên được chỉnh đường dẫn trong trang quản trị.

Đã thêm mục **Quản trị → Liên hệ**, gồm số điện thoại và đường dẫn Zalo. Bấm Lưu liên hệ để áp dụng cho chân trang và trang /contact. Để trống từng mục sẽ ẩn nút tương ứng. Chưa đặt thông tin liên hệ thật vì chủ web chưa cung cấp; dữ liệu thử chỉ nằm trong QA local.

## Vị trí mã nguồn

| Tệp | Công dụng |
|---|---|
| features/contact/types.ts | Kiểu dữ liệu hai trường liên hệ và revision |
| features/contact/server/contact-settings.ts | Kiểm tra đầu vào, đọc/lưu cấu hình và lịch sử sửa |
| features/contact/components/contact-links.tsx | Tải dữ liệu công khai và hiển thị hai nút |
| features/admin/components/admin-contact.tsx | Form quản trị, lưu thủ công, hiển thị lỗi/thành công |
| features/admin/components/admin.tsx | Thêm tab Liên hệ và tên thao tác trong lịch sử |
| features/admin/server/admin.ts | Đưa API liên hệ qua kiểm tra ADMIN và Origin có sẵn |
| server/api.ts | API GET công khai chỉ trả thông tin liên hệ |
| shared/api/public-cache.ts | Dùng cache công khai có sẵn, gộp yêu cầu trùng |
| components/site-footer.tsx | Đưa nhóm liên hệ sang bên phải như mẫu |
| app/contact/page.tsx | Dùng cùng dữ liệu với chân trang |
| app/globals.css | Nút tròn 44 px, màu, focus và kích thước form |
| tests/integration/contact-settings.test.ts | Kiểm thử quyền, dữ liệu và ghi đồng thời |

## Code trước và sau

Trước, `app/contact/page.tsx` chỉ có thông báo tĩnh:

```tsx
<p>Email và số điện thoại hỗ trợ công khai đang được bổ sung tại đây.</p>
```

Sau, trang dùng component cùng với footer:

```tsx
<ContactLinks />
```

Trong `features/contact/components/contact-links.tsx`, số điện thoại đã kiểm tra được gắn vào tel:, Zalo mở tab mới:

```tsx
{config.phone && <a className="contact-button contact-phone" href={`tel:${config.phone}`} aria-label={`Gọi điện ${config.phone}`} title={`Gọi điện ${config.phone}`}><Phone size={22} fill="currentColor" aria-hidden="true" /></a>}
{config.zaloUrl && <a className="contact-button contact-zalo" href={config.zaloUrl} target="_blank" rel="noopener noreferrer" aria-label="Liên hệ qua Zalo (mở tab mới)" title="Liên hệ qua Zalo"><span aria-hidden="true">Zalo</span></a>}
```

Không có link giả khi chưa cấu hình. Component báo trạng thái tải/lỗi riêng, không làm lỗi kết nối liên hệ chặn toàn bộ trang.

## Quyền sửa được kiểm tra ở server

`features/admin/server/admin.ts` dùng các guard hiện có trước khi chạy nhánh mới:

```ts
const user=await requireAdmin(db);
if(!['GET','POST'].includes(request.method))throw new AuthError('Phương thức không được hỗ trợ.',405);
if(request.method==='POST')requireSameOrigin(request);
if(path==='admin/contact')return request.method==='GET'?readContactSettings(db):saveContactSettings(db,raw,user.id);
```

Ẩn form với người thường chỉ là phần giao diện. API vẫn trả 401 khi chưa đăng nhập, 403 khi tài khoản không phải ADMIN hoặc nguồn yêu cầu không hợp lệ. Người sửa trong audit lấy từ phiên đăng nhập, không lấy từ body gửi lên.

API `/api/contact` chỉ nhận GET, trả `{ config }`, không trả revision, actor hay lịch sử quản trị. API quản trị dùng `private, no-store`.

## Kiểm tra đầu vào và lưu database

`features/contact/server/contact-settings.ts` kiểm tra số điện thoại:

```ts
const phone = z.string().max(40, 'Số điện thoại quá dài.').trim()
  .transform(value => value.replace(/[\s()-]/g, ''))
  .refine(value => value === '' || /^\+?\d{7,15}$/.test(value), 'Nhập số điện thoại từ 7 đến 15 chữ số.');
```

Giữ tối đa 40 ký tự nhập thô, bỏ dấu cách/ngoặc/gạch, sau đó chỉ cho phép 7–15 chữ số với dấu + tùy chọn. Chuỗi trống là ẩn nút.

Đường dẫn Zalo được kiểm tra bằng URL chuẩn của nền tảng:

```ts
const url = new URL(value);
return url.protocol === 'https:' && ['zalo.me', 'www.zalo.me'].includes(url.hostname)
  && !url.username && !url.password && !url.port && url.pathname !== '/';
```

Không cho javascript:, HTTP, tên miền giả giống Zalo, credentials trong URL hoặc port không chuẩn. Body dùng schema strict, giới hạn URL 500 ký tự.

Dùng đúng một dòng `site_settings` với key `contact_links`; không thêm bảng/migration. Lưu cấu hình và audit trong cùng `db.batch`. Câu lệnh UPDATE có điều kiện revision:

```sql
ON CONFLICT(key) DO UPDATE SET value=?,revision=site_settings.revision+1,updated_at=?
WHERE site_settings.revision=?
```

Nếu revision cũ, không có dòng thay đổi và API trả 409. Audit chỉ được INSERT khi `changes()=1`; nếu INSERT audit lỗi thì cả batch rollback. Chưa cấu hình thì GET trả hai trường rỗng và revision 0, không tự ghi dòng vào database.

## Luồng sử dụng

1. ADMIN mở tab Liên hệ → GET cấu hình và revision.
2. Nhập số điện thoại/Zalo → chỉ sửa bản nháp trong form.
3. Bấm Lưu → POST `{ config, revision }` → kiểm tra quyền, Origin, dữ liệu.
4. Database lưu cấu hình và lịch sử cùng batch → trả revision mới.
5. Form thông báo dưới nút Lưu; phát `ghien-contact-updated` để component liên hệ cùng tab tải lại.
6. Người truy cập website thấy nút công khai; tel: mở ứng dụng gọi điện, Zalo mở đường dẫn được cấu hình.

`useResource` và cache công khai được dùng lại. `/api/contact` thêm vào danh sách cache, giúp footer và trang Liên hệ không gửi các yêu cầu trùng đang chạy. Không thêm polling, WebSocket hay cache mới. Tab khác đang mở cần tải lại để nhận thay đổi.

## Review và cách giữ code đơn giản

- Có review cuối ở root và review độc lập bởi agent khác.
- Review phát hiện màu focus chung của footer đè lên màu trắng của icon; đã thêm `color: #fff` vào rule focus riêng.
- Test phát hiện giới hạn độ dài phone cần đặt trước trim; đã sửa và chạy lại đạt.
- Dùng lại bảng settings, audit, xác thực, Origin, hook API và icon Phone có sẵn.
- Không thêm dependency, biến môi trường, dịch vụ ngoài, migration, hệ thống ticket, hay trình sửa footer tổng quát.
- Không chạy kiểm tra cuộc gọi thật hoặc mở chat với số thử. Không ghi dữ liệu thử vào production.

## Kiểm thử đã thực hiện

- `npm run typecheck`: PASS.
- `npm test -- tests/integration/contact-settings.test.ts tests/integration/admin.test.ts tests/api/routes.test.ts tests/unit/performance-cache.test.ts`: **61/61 PASS**, 4 tệp.
- 6 test liên hệ kiểm tra: cấu hình rỗng; guest/listener/Origin sai; POST công khai không ghi; số điện thoại chuẩn hóa; URL nguy hiểm; xóa cấu hình; revision cạnh tranh; audit rollback khi lỗi.
- ESLint trên các tệp thay đổi: PASS. `git diff --check`: PASS.
- Sites `build-site.mjs`: PASS ở bản cuối. Vinext vẫn có thông báo phân loại route Unknown như trước.
- `npm run security:secrets` với Gitleaks 8.30.1 có sẵn: PASS, không có secret, 140 commit đã quét.
- QA local bằng CUA: đăng nhập ADMIN thử; URL sai bị từ chối và lỗi nằm dưới nút Lưu; lưu đúng hiện hai nút ngay; tải lại /contact vẫn giữ dữ liệu; xóa hai trường và lưu thì nút biến mất.
- Desktop và mobile 375×812: nút 44×44 px, màu trắng trên đỏ/xanh, không tràn ngang; đã reset viewport sau test.
- Chuẩn bị QA lần đầu bị hạn chế kết nối của sandbox; chạy lại với quyền phù hợp thành công, chỉ dùng `.qa/state`. Đã dừng server QA và đóng tab thử.
- Log có yêu cầu media cũ trong trình duyệt QA trả 404 sau khi reset fixture; không thuộc chức năng liên hệ. Các API liên hệ GET/POST hợp lệ trả 200, URL sai trả 400 như dự kiến.

## Triển khai và giới hạn

- Đã xuất bản Sites v39 thành công lúc 14:50 ngày 04/12/2026 (giờ Việt Nam), giữ audience public và environment revision 33.
- Commit source nội bộ: `f3252e9ab10966e1b442e14de1767f2aaaa9cb2a`; deployment `appgdep_6b1270beda44819191e360da239a4047`, trạng thái `succeeded`.
- Đã tải lại https://ghien-audio-moi.merindatyolariwin48b.chatgpt.site/contact trên trình duyệt, xác nhận nhóm Kết nối với Ghiền Audio và trạng thái chưa cấu hình đúng. Không ghi số thử lên production.
- Không push GitHub trong lượt này. Biên nhận này được lưu sau triển khai; code không đổi.
- Chủ web nhập số điện thoại và Zalo thật tại Quản trị → Liên hệ. Không điền số thử hoặc lấy email ADMIN làm liên hệ công khai.
- Kiểm tra định dạng không xác minh số điện thoại hoạt động hay chủ sở hữu tài khoản Zalo; quản trị viên cần nhập đúng kênh của mình.
- Báo cáo footer ngày 03/12 có thêm biên nhận triển khai từ lượt trước; đó không phải thay đổi tính năng mới.
