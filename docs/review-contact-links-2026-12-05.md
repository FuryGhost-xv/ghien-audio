# Cho phép dán liên kết cho nút Zalo — 05/12/2026

## Yêu cầu và kết quả

Không bắt buộc đường dẫn từ zalo.me. ADMIN có thể dán liên kết HTTP/HTTPS từ bất kỳ tên miền nào tại **Quản trị → Liên hệ → Liên kết nút Zalo**, rồi bấm **Lưu liên hệ**. Để trống sẽ ẩn nút. Tên và hình nút Zalo vẫn giữ nguyên.

Thay đổi code và kiểm thử tự động ngày 04/12; hoàn tất kiểm tra giao diện và xuất bản ngày 05/12. Bản sửa chỉ gồm validation URL, lời hướng dẫn trong form và kiểm thử liên quan.

## Vị trí và code thực tế

### 1. `features/contact/server/contact-settings.ts`

Trước, kiểm tra giới hạn vào HTTPS của zalo.me, phải có đường dẫn và không có port:

```ts
const url = new URL(value);
return url.protocol === 'https:' && ['zalo.me', 'www.zalo.me'].includes(url.hostname)
  && !url.username && !url.password && !url.port && url.pathname !== '/';
```

Sau, bỏ điều kiện tên miền, đường dẫn và port:

```ts
const zaloUrl = z.string().max(500, 'Liên kết quá dài.').trim().refine(value => {
  if (!value) return true;
  try {
    const url = new URL(value);
    return /^https?:\/\//i.test(value) && !url.username && !url.password;
  } catch { return false; }
}, 'Dán liên kết bắt đầu bằng http:// hoặc https://, không chứa thông tin đăng nhập.');
```

`new URL` kiểm tra cú pháp; biểu thức ngắn yêu cầu tiền tố HTTP/HTTPS đầy đủ. Không cho `javascript:`, `data:`, `file:`, đường dẫn tương đối hoặc URL chứa username/password. Giới hạn vẫn là 500 ký tự trước khi bỏ khoảng trắng hai đầu. Query và fragment được giữ nguyên, không viết lại địa chỉ.

Giữ tên trường `zaloUrl` để dùng lại dữ liệu hiện có. Không thay schema, không migration, không thêm bảng. Server chỉ lưu liên kết, không gọi đến địa chỉ đó.

### 2. `features/admin/components/admin-contact.tsx`

Trước: nhãn “Đường dẫn Zalo”, placeholder `https://zalo.me/…`, hướng dẫn “Dùng đường dẫn HTTPS từ zalo.me.”

Sau:

```tsx
<label>Liên kết nút Zalo<input type="url" maxLength={500} value={config.zaloUrl} onChange={event => edit('zaloUrl', event.target.value)} placeholder="Dán liên kết tại đây" aria-describedby="contact-zalo-help" /></label>
<p id="contact-zalo-help" className="small muted">Dán liên kết bạn muốn mở khi bấm nút. Hỗ trợ http:// và https://, không giới hạn tên miền.</p>
```

Giữ input URL gốc của trình duyệt và nút Lưu thủ công. Không thêm bộ chuyển đổi link hoặc state mới.

### 3. `tests/integration/contact-settings.test.ts`

Thêm trường hợp lưu và đọc lại các dạng link ngoài zalo.me:

```ts
const links = ['https://zaloapp.com/qr/p/example', 'https://example.invalid/', 'http://example.invalid/contact', 'https://example.invalid:8443/path?source=web#contact'];
for (const [revision, link] of links.entries()) {
  const response = await save({ config: { ...config, zaloUrl: ` ${link} ` }, revision });
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ config: { ...config, zaloUrl: link }, revision: revision + 1 });
  expect(await (await handleApiRequest(request('contact'))).json()).toEqual({ config: { ...config, zaloUrl: link } });
}
```

Các mẫu HTTP, tên miền ngoài Zalo, root URL và port được chuyển sang nhóm hợp lệ. Nhóm bị từ chối bổ sung `data:`, `file:`, URL tương đối, URL thiếu `//` và credentials.

## Luồng hoạt động

1. ADMIN dán link vào bản nháp của form.
2. Bấm Lưu → API kiểm tra ADMIN, Origin, dữ liệu và revision như trước.
3. Lưu vào dòng settings hiện có; audit được ghi cùng batch.
4. Footer/trang Liên hệ đọc lại cấu hình và gắn nguyên địa chỉ vào `href`; mở tab mới với `noopener noreferrer`.

Không đổi quyền truy cập, chống ghi đè revision, audit, cache công khai hoặc số điện thoại.

## Review và đơn giản hóa

- Dùng Ponytail: sửa ngay validator đang có; không thêm dependency, tầng xử lý hoặc cơ chế dò tên miền.
- Có review diff của người thực hiện và review độc lập bởi agent khác.
- Review phát hiện `new URL` có thể chấp nhận dạng rút gọn như `https:example.invalid/contact`, trong khi `href` nguyên chuỗi có thể bị trình duyệt hiểu khác. Đã yêu cầu tiền tố `http://` hoặc `https://` và thêm kiểm thử hồi quy cho dạng thiếu dấu `/`.
- Sau khi sửa phát hiện trên, không còn vấn đề được ghi nhận trong phạm vi diff.
- Báo cáo liên hệ ngày 04/12 có thêm biên nhận v39 từ lượt trước; đây chỉ là cập nhật tài liệu.

## Kiểm thử

- `npm run typecheck`: PASS.
- `npm test -- tests/integration/contact-settings.test.ts`: **7/7 PASS** ở code cuối. Bao gồm quyền ADMIN, Origin, URL hợp lệ/không hợp lệ, revision cạnh tranh và rollback audit.
- ESLint trên ba tệp thay đổi: PASS.
- `git diff --check`: PASS. Gitleaks quét working tree và lịch sử 141 commit: không phát hiện secret.
- Sites `build-site.mjs`: PASS ở code cuối. Có thông báo Vinext phân loại route Unknown và cảnh báo thời gian plugin build; build hoàn tất thành công.
- QA giao diện local: dán `https://example.invalid/support?source=qa#contact`, bấm Lưu, nhận thông báo thành công; đọc `href` nút và xác nhận trùng nguyên địa chỉ. Xóa trường rồi lưu: nút ẩn lại. Các API liên hệ trả 200.
- QA dùng database local có sẵn; không ghi link thử vào dữ liệu công khai. Đã đóng tab thử và dừng server local. Không kiểm tra lại responsive vì bố cục không đổi.
- Log local có một media fixture cũ trả 404; không liên quan đến thao tác lưu liên kết.

## Triển khai và giới hạn

- Đã xuất bản Sites v40 thành công lúc 05:39 ngày 05/12/2026 (giờ Việt Nam), giữ audience public và environment revision 33.
- URL: https://ghien-audio-moi.merindatyolariwin48b.chatgpt.site
- Commit source nội bộ: `ac22a4b74ab61755c1112210ab8dc9369b054170`; deployment `appgdep_6b13412742ec81919554f56d8e0658e5`, trạng thái `succeeded`.
- Không push GitHub trong lượt này. Biên nhận này được ghi sau xuất bản, không đổi code đã kiểm thử.
- Vẫn cần link đầy đủ bắt đầu bằng `http://` hoặc `https://`; tên miền trần như `example.com` không tự thêm giao thức.
- Kiểm tra cú pháp không bảo đảm trang đích còn hoạt động hoặc đúng người nhận. ADMIN quyết định địa chỉ của nút.
