# Hiển thị giờ và ngày trong lịch sử chỉnh sửa

Ngày 14/12/2026

Trong cột **Thời gian**, giờ hiện ở dòng trên, ví dụ `07:26:04`. Ngày ở dòng dưới, ví dụ `14/12/26`.

## Code đã sửa

`features/admin/components/admin-audit.tsx` trước đây hiển thị một chuỗi có cả giờ và ngày.

```tsx
<time dateTime={item.time}>{dateTime.format(new Date(item.time))}</time>
```

Hai formatter `Intl.DateTimeFormat` hiện dùng cùng múi giờ `Asia/Bangkok` để tạo riêng chuỗi giờ và chuỗi ngày.

```tsx
<time dateTime={item.time}>
  {auditTime.format(Date.parse(item.time))}<br/>
  {auditDate.format(Date.parse(item.time))}
</time>
```

`<br/>` đặt ngắt dòng cố định ngay sau giờ. Thuộc tính `dateTime` tiếp tục mang mốc thời gian gốc của bản ghi. Đây là thay đổi hiển thị, dùng định dạng sẵn của trình duyệt và không cần chỉnh CSS, cơ sở dữ liệu hay API.

## Review và kiểm thử

- Tự review diff. Hai formatter được tạo một lần ở cấp module.
- `npm run typecheck`, ESLint trên hai tệp đã sửa và build Sites đều đạt.
- `tests/e2e/admin-audit.spec.ts` kiểm tra văn bản hiển thị có giờ ở dòng đầu và ngày ở dòng kế. Playwright đạt 2/2 trên desktop và mobile trong QA cục bộ.
- Thay đổi được chuẩn bị để xuất bản trên Sites. GitHub cập nhật theo lịch riêng.
