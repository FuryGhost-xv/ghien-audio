# Báo cáo chân trang và các trang thông tin — 03/12/2026

## Yêu cầu và kết quả

Thêm phần cuối trang theo ảnh mẫu: logo bên trái; liên hệ, hỗ trợ người dùng, bảo mật và điều khoản bên phải. Dùng màu đen/xanh hiện có của Ghiền Audio. Ảnh mẫu là footer nên thay footer cũ, không thay header phía trên.

Desktop có bốn cột. Tablet chuyển hai cột; mobile đưa logo lên một hàng riêng, các nhóm thông tin bên dưới. Các liên kết mở trang thật, không dùng dấu # làm đích giả.

Thông tin email/điện thoại hỗ trợ chưa được chủ web cung cấp. Đã hỏi trong chat; không dùng email tài khoản ADMIN làm thông tin công khai. Trang Liên hệ ghi rõ thông tin trực tiếp đang được bổ sung và dẫn đến cách báo lỗi chương hiện có.

## Tệp thay đổi

| Tệp | Công dụng |
|---|---|
| `components/site-footer.tsx` | Logo, ba nhóm điều hướng cuối trang |
| `components/shell.tsx` | Dùng footer mới cho các trang trong shell |
| `app/globals.css` | Grid responsive, cỡ chữ, trạng thái hover/focus, bố cục trang thông tin |
| `app/contact/page.tsx` | Liên hệ và thông tin cần gửi khi phản ánh |
| `app/support/page.tsx` | Hướng dẫn nghe/tìm truyện, báo lỗi, khôi phục mật khẩu, tiến độ cục bộ |
| `app/privacy/page.tsx` | Mô tả việc sử dụng dữ liệu theo chức năng hiện có |
| `app/terms/page.tsx` | Quy tắc tài khoản, nội dung và sử dụng website |

## Code trước và sau

Trước — `components/shell.tsx` chỉ có tên và mô tả:

```tsx
<footer className="site-footer">
  <span>ghiền audio.</span>
  <p>Một câu chuyện hay. Một trải nghiệm nghe trọn vẹn.</p>
</footer>
```

Sau — shell dùng một component cố định:

```tsx
import { SiteFooter } from './site-footer';
// Sau phần main:
<SiteFooter />
```

Logo trong `components/site-footer.tsx` dùng lại `BrandMark` hiện có:

```tsx
<Link prefetch={false} href="/" className="brand footer-brand" aria-label="Ghiền Audio — Trang chủ">
  <BrandMark />
  <span>ghiền<span className="brand-secondary">audio</span><span className="brand-dot">.</span></span>
</Link>
```

Các liên kết hỗ trợ/bảo mật là điều hướng có sẵn của framework, không có state hay API mới:

```tsx
<nav className="footer-group" aria-label="Chính sách và điều khoản">
  <h2>Thông tin</h2>
  <Link prefetch={false} href="/privacy">Chính sách bảo mật</Link>
  <Link prefetch={false} href="/terms">Điều khoản sử dụng</Link>
</nav>
```

`prefetch={false}` áp dụng cho tất cả liên kết mới để không tải sẵn các trang thông tin khi người dùng chỉ xem footer. Không thay đổi menu thể loại hoặc luồng tải trang đã kiểm tra ở lượt trước; chưa tuyên bố sửa lỗi tải trang chập chờn.

CSS chính trong `app/globals.css`:

```css
.site-footer {
  display: grid;
  grid-template-columns: minmax(220px, 1.5fr) repeat(3, minmax(0, 1fr));
  align-items: start;
  gap: 32px;
}
```

Trong breakpoint tối đa 1020 px, grid chuyển hai cột. Trong breakpoint tối đa 760 px:

```css
.footer-intro { grid-column: 1 / -1; }
.footer-group a { min-height: 44px; display: flex; align-items: center; }
```

Giữ quy tắc khoảng trống đáy mobile đang có để thanh điều hướng cố định không che các mục cuối trang. Xóa các quy tắc flex/order cũ không còn dùng cho footer.

Trang thông tin là JSX tĩnh. Ví dụ `app/support/page.tsx`:

```tsx
<section id="bao-loi-chuong">
  <h2>Báo lỗi chương</h2>
  <p>Đăng nhập, mở truyện rồi bấm Báo lỗi ở chương gặp vấn đề. Chọn loại lỗi và mô tả rõ đoạn bị mất tiếng, sai nội dung hoặc không phát được.</p>
  <p>Kiểm tra kết nối và âm lượng thiết bị trước khi gửi. Nếu một chương đã có phản ánh tương tự, bạn không cần gửi lặp lại.</p>
</section>
```

Liên kết `/support#bao-loi-chuong` đưa người đọc đến đúng phần hướng dẫn. `scroll-margin-top: 100px` giúp tiêu đề tránh header cố định.

## Luồng hoạt động và dữ liệu

1. Shell hiển thị footer sau nội dung chính.
2. Người đọc bấm logo để về trang chủ hoặc bấm mục thông tin để mở route tương ứng.
3. Trang mới hiển thị nội dung tĩnh, vẫn dùng shell chung.
4. Liên kết Quên mật khẩu dùng route sẵn có; lượt này không thay đổi việc gửi email.
5. Nội dung bảo mật phân biệt dữ liệu tài khoản/thư viện trên hệ thống, tiến độ/audio mới cục bộ, bình luận công khai và báo lỗi dành cho quản trị.

Không thêm database, migration, môi trường, dependency, dịch vụ ngoài hay quyền mới. Không thêm form liên hệ/ticket system khi chưa được yêu cầu. Không tạo thông tin doanh nghiệp, số điện thoại, thời hạn phản hồi hoặc cam kết xóa dữ liệu chưa có.

## Review và đơn giản hóa

- Đã review diff cuối ở root và có review độc lập chỉ đọc bởi agent khác.
- Không có lỗi code cần chặn triển khai.
- Bỏ class `information-heading` không được CSS dùng trong cả bốn trang.
- Dùng lại logo và token màu; không thêm thư viện icon hoặc ảnh mới.
- Giữ bốn trang static riêng, không tạo lớp cấu hình/router/component tổng quát chỉ để chứa vài đoạn nội dung.
- Có nhãn cho footer/nav, focus bàn phím và vùng bấm mobile 44 px.
- Báo cáo MP3 ngày 03/12 có thêm biên nhận triển khai từ lượt trước; phần đó không phải tính năng mới của lượt footer.

## Kiểm tra đã thực hiện

- `npm run typecheck`: PASS.
- `npx eslint components/site-footer.tsx components/shell.tsx app/contact/page.tsx app/support/page.tsx app/privacy/page.tsx app/terms/page.tsx --max-warnings 0`: PASS.
- Sites `build-site.mjs`: PASS ở bản cuối. Có một lần EPERM do preview Wrangler đang giữ thư mục dist trên Windows; dừng preview rồi build lại thành công. Thông báo phân loại route Unknown của Vinext vẫn có như trước.
- `npm run security:secrets` với `GITLEAKS_BIN` trỏ bản 8.30.1 đã có trên máy: PASS; không phát hiện secrets, đã quét 139 commit. Lần đầu không tìm thấy binary trên PATH; không cài thêm dependency.
- `git diff --check`: PASS.
- Kiểm tra trình duyệt local bằng CUA: desktop 1440, tablet 768, mobile 375; trang hỗ trợ ở 320 px. Không tràn ngang ở các kích thước đã đo. Các link mobile có vùng bấm ít nhất 44 px.
- Đã bấm các liên kết Liên hệ, Hỗ trợ, Bảo mật, Điều khoản, Quên mật khẩu và anchor Báo lỗi chương; đều tới đúng nội dung.
- Bản build chạy Wrangler local với D1/R2 QA: GET /, /contact, /support, /privacy, /terms, /forgot-password đều HTTP 200 và có footer mới.
- Không chạy lại bộ TTS/database hay thêm unit test chỉ kiểm tra text JSX vì lượt này là nội dung tĩnh/CSS.
- Preview dev ban đầu không có bảng dữ liệu catalog nên hiển thị lỗi thư viện local; việc đó không nằm trong thay đổi footer. HTTP trên bản build QA có dữ liệu đã kiểm tra thành công. Không dùng dữ liệu production để test.

## Triển khai và giới hạn

- Đã xuất bản Sites v38 lúc 20:10 ngày 03/12/2026 (giờ Việt Nam), trạng thái `succeeded`.
- Mã nguồn nội bộ: `386428b89686abd75adececbc6ebf97f7a3529d9`; deployment: `appgdep_6b116a32e7d08191890c7f46a0c855d6`; environment revision 33.
- Web công khai: https://ghien-audio-moi.merindatyolariwin48b.chatgpt.site/ . Đã tải lại trang chủ, nhìn thấy footer mới và bấm Thông tin liên hệ tới đúng trang `/contact` trên bản công khai.
- Không cập nhật GitHub trong lượt này. Biên nhận này được lưu sau khi xuất bản; phần code đã triển khai không đổi.
- Email/điện thoại/Zalo công khai còn chờ chủ web cung cấp.
- Nội dung bảo mật/điều khoản mô tả vận hành và quy tắc hiện tại; không thêm thông tin pháp nhân hoặc cam kết tuân thủ pháp luật chưa được xác minh.
