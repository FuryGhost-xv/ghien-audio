# Ghiền Audio · Căn ô tìm tài khoản và nút Tìm

Trong `features/admin/components/admin-accounts.tsx`, biểu mẫu đổi từ lớp `cloud-admin-filter-row` sang `admin-account-search`. Lớp cũ dùng hàng flex và kéo nút cao bằng cả nhóm gồm nhãn, ô nhập và khoảng cách bên dưới. Vì vậy nút cao hơn ô tìm.

```css
.admin-account-search { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:end; gap:12px; margin-bottom:16px; }
.admin-account-search > .cloud-admin-search { min-width:0; margin:0; }
.admin-account-search input, .admin-account-search > .button { height:48px; }
.admin-account-search > .button { padding-block:0; }
```

Trong `app/globals.css`, lưới giữ nút và ô nhập thẳng đáy. Cột ô nhập co theo màn hình, cột nút lấy chiều rộng theo chữ. Khoảng cách với phần bên dưới đặt ở form để không làm lệch nhãn. Cả hai dùng cùng chiều cao 48 px.

Rà diff xác nhận chỉ đổi lớp và CSS của hàng tìm tài khoản. Hàm tìm kiếm, nút gửi bằng Enter, dữ liệu, quyền, API và các màn hình quản trị khác giữ cách hoạt động hiện có. Không thêm bảng, migration hay dependency.

`git diff --check` và `build-site.mjs` thành công. Nguồn ban đầu là Sites v46 tại `200d16f7827241fefef549c8abc5aab23c939d38`.
