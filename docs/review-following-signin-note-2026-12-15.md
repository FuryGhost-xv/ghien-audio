# Bỏ dòng nhắc đăng nhập trên trang Theo dõi

Ngày 15/12/2026

`features/library/components/collection.tsx` bỏ đoạn văn nằm dưới danh sách trong `FollowingView`.

```tsx
<p className="small muted">
  Đăng nhập để sử dụng bộ sưu tập của bạn trên nhiều thiết bị.
</p>
```

Nội dung theo dõi được hiển thị qua các nhánh đang tải, gặp lỗi, có truyện và danh sách trống. Đoạn JSX đã gỡ là dòng nhắc hiển thị sau toàn bộ các nhánh đó. Diff chỉ xóa đoạn này trong mã ứng dụng.

Đã review diff, chạy `git diff --check` và build Sites. Bốn lượt kiểm thử theo dõi trên desktop và mobile đều đạt.
