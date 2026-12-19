# Màu biểu tượng Đăng xuất

Ngày 14/12/2026

Trước đây màu đỏ `#ff5050` chỉ áp dụng cho chữ. Trong `features/accounts/components/account-menu.tsx`, biểu tượng và chữ giờ dùng chung một lớp CSS.

```tsx
<LogOut size={18} aria-hidden="true" className="user-account-logout-color"/>
<span className="user-account-logout-color">{busy ? 'Đang đăng xuất…' : 'Đăng xuất'}</span>
```

`app/globals.css` đặt `.user-account-logout-color { color:#ff5050; }`. Biểu tượng SVG lấy màu nét từ `currentColor`, nên một quy tắc áp dụng được cho cả hai phần.

Đã review diff, chạy `git diff --check`, TypeScript, ESLint cho tệp đã sửa và build Sites. Các kiểm tra đều đạt và màu xuất hiện trong CSS của bản build.
