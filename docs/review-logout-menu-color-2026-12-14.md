# Màu chữ Đăng xuất

Ngày 14/12/2026

Chữ **Đăng xuất** và trạng thái **Đang đăng xuất…** dùng màu đỏ trong menu tài khoản. Trước đây nhãn là văn bản trực tiếp trong mục menu và nhận màu chung của mục.

`features/accounts/components/account-menu.tsx` bọc phần chữ vào một phần tử riêng.

```tsx
<LogOut size={18} aria-hidden="true"/>
<span className="user-account-logout-label">{busy ? 'Đang đăng xuất…' : 'Đăng xuất'}</span>
```

`app/globals.css` đặt màu riêng cho nhãn.

```css
.user-account-logout-label { color:#f87171; }
```

Đặt màu trên nhãn giúp chữ vẫn đỏ khi mục menu được trỏ hoặc chọn bằng bàn phím. Tỷ lệ tương phản với nền menu khoảng 6,77:1, với nền khi mục được chọn khoảng 5,33:1.

Đã review diff, chạy TypeScript, ESLint cho tệp đã sửa và build Sites. Cả ba đều đạt. Đã kiểm tra quy tắc màu có trong CSS của bản build. Đây là thay đổi hiển thị, dùng lại luồng đăng xuất hiện có.
