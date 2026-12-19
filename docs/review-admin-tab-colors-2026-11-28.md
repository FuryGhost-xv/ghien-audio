# Báo cáo code: màu tab quản trị

Ngày 28/11/2026. Áp dụng Ponytail: sửa CSS hiện có, dùng biến màu có sẵn.

## Yêu cầu và nguyên nhân

Các tab chưa chọn cần cùng tông tối của web; tab đang chọn vẫn xanh. Rule riêng của tab chưa đặt background/border, có thể để lộ nền nút mặc định xám của trình duyệt. Thanh chứa đã dùng `--surface`; trạng thái active đã dùng `--brand-soft` và `--brand` đúng yêu cầu.

## Code thay đổi

Tệp `app/globals.css`, nhóm `.cloud-admin-tabs`.

Trước:

```css
.cloud-admin-tabs [data-slot='tabs-trigger'] { flex:none; font-size:14px; padding:11px 16px; min-height:42px; color:var(--text-secondary); }
```

Sau:

```css
.cloud-admin-tabs [data-slot='tabs-trigger'] { flex:none; font-size:14px; padding:11px 16px; min-height:42px; border:0; border-radius:6px; background:transparent; color:var(--text-secondary); box-shadow:none; }
.cloud-admin-tabs [data-slot='tabs-trigger']:hover { background:var(--hover); color:var(--text); }
.cloud-admin-tabs [data-slot='tabs-trigger'][data-state='active'] { color:var(--brand); background:var(--brand-soft); }
```

Rule active cuối là code có sẵn, giữ nguyên. Nền tab chưa chọn trong suốt nên cùng nền thanh `--surface` (#181818); hover dùng `--hover` (#282828). Tab đang chọn giữ nền #133520 và chữ #22c55e. Active đặt sau hover, cùng độ ưu tiên selector, nên rê chuột trên tab đang chọn vẫn xanh.

Click tab → Radix cập nhật `data-state` → CSS tô đúng màu. Không thêm state, component, JavaScript hoặc dependency. Focus bàn phím vẫn dùng outline toàn web; selector chỉ áp dụng vùng tab quản trị. Kích thước/chữ và quy tắc cuộn trên mobile giữ nguyên.

## Review và xác minh

- Đã đọc component Tabs, các caller quản trị và CSS liên quan; dùng đúng scope hiện có.
- Review độc lập đã đọc diff cuối: thứ tự active/hover, nền nút mặc định, focus và mobile đều đúng; không có phát hiện cần sửa.
- `git diff --check`: PASS.
- `node <Sites plugin>/scripts/build-site.mjs`: PASS.
- Đây là thay đổi màu CSS có thể đảo ngược, không thêm unit test mô phỏng lại CSS hoặc chạy các kiểm thử AI/database ngoài phạm vi. Màu và đổi trạng thái tab được kiểm tra trên web thật sau triển khai.

## Triển khai và giới hạn

Base nội bộ `654cefe6fd33b1555b8979a0302744ee62e7392c`, Site version 25. Đúng project `appgprj_6ad9b1fa20a8819194dda408d0643cf7`.

Không đổi API, database, migration, môi trường, quyền hay dữ liệu người dùng. Không cập nhật GitHub trong yêu cầu này. Báo cáo và CSS được đưa lên source nội bộ Sites; kết quả triển khai thật được bổ sung sau khi hoàn thành. Không đo hoặc tuyên bố cải thiện tốc độ cho thay đổi màu.
