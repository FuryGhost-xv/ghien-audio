# Làm đậm màu đỏ của chữ Đăng xuất

Ngày 14/12/2026

`app/globals.css` đổi chữ **Đăng xuất** trong menu tài khoản từ `#f87171` sang sắc đỏ đậm hơn.

```css
.user-account-logout-label { color:#ff5050; }
```

Đã review thay đổi một dòng CSS, chạy `git diff --check` và build Sites thành công. Màu mới có độ tương phản khoảng 5,81:1 trên nền menu và 4,57:1 khi mục được chọn.
