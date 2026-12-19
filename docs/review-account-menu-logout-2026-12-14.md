# Chuyển Đăng xuất vào menu tài khoản

Ngày 14/12/2026

Mục **Đăng xuất** nằm cuối menu tên tài khoản hoặc ảnh đại diện trên thanh đầu trang. Trước đây phải vào trang hồ sơ để dùng nút này.

## Code và luồng xử lý

`features/accounts/components/account.tsx` trước đây giao thao tác cho nút trong `ProfileView`.

```tsx
<ProfileView initialUser={data.user} onLogout={()=>void logout()} busy={busy}/>
```

Trang hồ sơ hiện chỉ nhận dữ liệu hồ sơ.

```tsx
if(data?.user)return <ProfileView initialUser={data.user}/>;
```

`features/accounts/components/account-menu.tsx` nhận thao tác trực tiếp từ mục menu.

```tsx
<DropdownMenuItem disabled={busy} onSelect={event => {
  event.preventDefault();
  void logout();
}}>
  <LogOut size={18} aria-hidden="true"/>{busy ? 'Đang đăng xuất…' : 'Đăng xuất'}
</DropdownMenuItem>
```

`preventDefault()` giữ menu mở khi chờ phản hồi. Mục tạm khóa để người dùng không bấm hai lần. Khi yêu cầu thất bại, trạng thái chờ được đặt lại và thông báo xuất hiện ngay dưới mục để người dùng thử lại.

```ts
await api('/api/auth/logout', {});
selectDeviceIdentity('guest');
window.location.reload();
```

API hiện có xóa phiên và cookie đăng nhập. Sau khi thành công, trình duyệt chuyển danh tính trên thiết bị sang khách và tải lại trang hiện tại. Trên trang hồ sơ, người dùng thấy lại biểu mẫu đăng nhập.

`features/accounts/components/profile.tsx` bỏ nút cũ và hai props riêng cho đăng xuất. `app/globals.css` bỏ kiểu của nút cũ và căn thông báo lỗi trong menu.

## Review và kiểm thử

- Tự review diff. Dùng lại menu Radix, API đăng xuất, helper danh tính trên thiết bị và kiểu lỗi của web. Phần thay đổi thuộc giao diện, không cần migration, biến môi trường hay dependency mới.
- `npm run typecheck`, `npm run lint` và build Sites đạt. `npm test` đạt 418/418.
- `tests/e2e/website.spec.ts` kiểm tra vị trí cuối menu, lỗi tạm thời và thử lại, danh tính khách, và việc phiên cũ không còn truy cập trang quản trị. Các test liên quan dùng nút mở menu làm dấu hiệu đăng nhập thành công.
- Playwright xác minh 40 kịch bản liên quan qua các lượt chạy. Lượt đầu đạt 31/40. Một test dùng sai tên truy cập của menu, tám test mobile vướng trạng thái QA dùng chung. Sau khi sửa tên selector và chạy lại bằng dữ liệu QA mới, desktop đạt 1/1 và mobile đạt 8/8 trong nhóm chạy lại. Phạm vi này bỏ qua test tải audio cũ `E-ADMIN`.

## Triển khai

Mã nguồn được đóng gói cho Sites. GitHub cập nhật theo lịch riêng.
