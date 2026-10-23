# Báo cáo thêm truyện và chương trong trang quản trị

Ngày: 2026-10-24

## Yêu cầu và kết quả

Trang quản trị trước đây chỉ sửa được truyện đã có. Chức năng thêm chương đã tồn tại nhưng chỉ xuất hiện sau khi mở một truyện, vì vậy trên Site mới có dữ liệu trống quản trị viên không có truyện để bắt đầu.

Sau thay đổi này, quản trị viên có thể:

1. Mở tab **Quản lý truyện**.
2. Bấm **Thêm truyện**.
3. Nhập tên truyện, tác giả và ngôn ngữ nguồn.
4. Tạo một truyện mới ở trạng thái ẩn.
5. Được chuyển thẳng sang trình chỉnh sửa truyện.
6. Mở tab **Chương audio**, tạo chương nháp hoặc tải MP3 và xuất bản.

Truyện mới mặc định ẩn để dữ liệu chưa hoàn thiện không xuất hiện ngoài website.

## Mã nguồn đã thay đổi

### `features/admin/server/admin.ts`

Thêm schema nhỏ cho ba trường bắt buộc khi khởi tạo:

```ts
const newNovel = z.object({
  title: z.string().trim().min(1).max(300),
  author: z.string().trim().max(300),
  sourceLanguage: z.string().trim().min(1).max(100),
}).strict();
```

Thêm endpoint `POST /api/admin/novels`. Server tự sinh UUID, tạo dữ liệu ban đầu và ghi lịch sử quản trị:

```ts
if (path === 'admin/novels' && request.method === 'POST') {
  const input = newNovel.parse(raw);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const data = {
    id,
    title: input.title,
    author: input.author,
    sourceLanguage: input.sourceLanguage,
    description: '',
    genres: [],
    tags: [],
    status: 'ONGOING',
    chapterCount: 0,
    audioChapterCount: 0,
    totalDurationSeconds: 0,
    listeningCount: 0,
    followers: 0,
    updatedAt: now,
  };

  await db.batch([
    db.prepare('INSERT INTO novels(id,data,visible,revision) VALUES(?,?,0,0)')
      .bind(id, JSON.stringify(data)),
    db.prepare("INSERT INTO admin_audit(...) SELECT ...,'novel.create',... WHERE changes()=1"),
  ]);
}
```

Công dụng:

- Chỉ tài khoản `ADMIN` mới gọi được vì endpoint tiếp tục đi qua `requireAdmin`.
- `requireSameOrigin` tiếp tục bảo vệ yêu cầu POST.
- Truyện có `revision = 0`, đúng revision mà luồng thêm chương hiện tại cần.
- Tạo truyện và ghi audit trong cùng một D1 batch.

### `features/admin/components/admin.tsx`

Trước đây phần danh sách chỉ có tiêu đề và số truyện:

```tsx
<h2>Truyện đã xuất bản</h2>
<span>{matches.length} truyện</span>
```

Sau thay đổi, phần này trở thành màn quản lý và có nút tạo:

```tsx
<h2>Quản lý truyện</h2>
<div className="cloud-admin-section-actions">
  <span>{matches.length} truyện</span>
  <button className="button button-primary" onClick={() => setCreating(true)}>
    <Plus size={16}/>Thêm truyện
  </button>
</div>
```

Biểu mẫu tạo truyện dùng API client hiện có:

```tsx
const result = await api<{novel: AdminNovel}>('/api/admin/novels', draft);
onCreated(result.novel);
```

Sau khi API trả về, dialog tạo được đóng và `AdminNovelEditor` hiện có được mở với truyện vừa tạo. Cách này tái sử dụng toàn bộ phần sửa thông tin, chọn thể loại và quản lý chương, không tạo thêm màn quản trị song song.

Tên tab được đổi từ **Truyện đã xuất bản** thành **Quản lý truyện** vì danh sách hiện chứa cả truyện ẩn và truyện đang hiển thị. Thống kê đầu trang cũng đổi thành **tổng số truyện**.

### `app/globals.css`

Thêm một quy tắc căn hàng cho số lượng và nút tạo:

```css
.cloud-admin-section-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}
```

Không thay đổi bố cục hoặc breakpoint khác.

### Kiểm thử

`tests/integration/admin.test.ts` kiểm tra:

- Chuỗi đầu vào được trim.
- Truyện mới được lưu ẩn với revision 0.
- Audit `novel.create` được tạo.
- Truyện vừa tạo nhận được chương nháp đầu tiên.
- Chương được đánh dấu `managed_by = cloud`.

`tests/e2e/full-coverage.spec.ts` kiểm tra trên cả desktop và mobile:

```text
Quản lý truyện
→ Thêm truyện
→ Tạo truyện
→ Chương audio
→ Thêm chương
→ Lưu bản nháp
```

Kho nguồn thiếu hai fixture mà bộ E2E đã tham chiếu. Đã bổ sung:

- `tests/fixtures/silence.mp3`: MP3 im lặng 20 giây đúng mô tả đã có trong `tests/fixtures/README.md`.
- `tests/fixtures/profile.webp`: ảnh WebP tổng hợp dùng riêng cho kiểm thử avatar/banner.

`tests/e2e/website.spec.ts` được sửa để dùng `/favicon.svg`, đúng dữ liệu mẫu mới, thay cho đường dẫn ảnh của prototype cũ không còn tồn tại.

## Luồng thực thi

```text
Admin bấm Thêm truyện
→ CreateNovelForm gửi POST /api/admin/novels
→ server xác thực tài khoản ADMIN và same-origin
→ Zod kiểm tra tên, tác giả, ngôn ngữ
→ D1 tạo bản ghi novels ở trạng thái ẩn
→ D1 ghi admin_audit
→ giao diện mở AdminNovelEditor
→ admin tạo chương nháp hoặc tải MP3
→ chapterManagement lưu chapters và cập nhật revision truyện
```

## Lý do chọn cách này

- Dùng lại bảng `novels`, `chapters` và `admin_audit` hiện có.
- Dùng lại `AdminNovelEditor` và `ChapterManager` hiện có.
- Chỉ thêm một endpoint và một biểu mẫu khởi tạo nhỏ.
- Không tạo service, repository, state toàn cục hoặc màn hình mới.
- Truyện ẩn mặc định ngăn nội dung chưa hoàn thiện xuất hiện công khai.

## Database, cấu hình và phụ thuộc

- Không thêm bảng.
- Không thêm cột hoặc migration.
- Không thêm biến môi trường.
- Không thêm dependency vào `package.json` hoặc `package-lock.json`.
- Không thay đổi D1/R2 binding.
- Không thay đổi dịch vụ Qwen/CosyVoice.

FFmpeg chỉ được tải tạm để tạo lại fixture MP3 bị thiếu; nó không được thêm vào dependency của dự án.

## Review code

Đã review toàn bộ diff theo các điểm: logic trùng, state thừa, abstraction không cần thiết, code không dùng, side effect, validation và thay đổi ngoài yêu cầu.

Kết quả:

- Không tạo logic quản lý chương mới; tái sử dụng `ChapterManager`.
- Không tạo schema database mới.
- Trạng thái giao diện mới chỉ có một boolean `creating` và state cục bộ của biểu mẫu.
- API tạo truyện dùng cùng bảo vệ quyền admin và same-origin như các thao tác quản trị khác.
- Sửa fixture E2E tách biệt với hành vi production.
- Không còn phát hiện cần sửa sau review.

## Kết quả kiểm tra

- `npm run typecheck`: đạt.
- `npm run lint`: đạt, không có warning.
- `npm test`: 20 tệp, 164 bài đạt.
- `npm run test:coverage`: 20 tệp, 164 bài đạt; line coverage 93,94%.
- `npm run build`: đạt, Vinext build đủ client, server, RSC và SSR.
- `npm run test:e2e`: 34 bài đạt, 4 bài bỏ qua theo cấu hình desktop/mobile; 0 bài lỗi.
- `git diff --check`: không có lỗi whitespace; Git chỉ cảnh báo quy ước CRLF của Windows.

## Triển khai và Git

Tại thời điểm viết báo cáo:

- Mã đã được kiểm tra trong checkout Site mới.
- Chưa đẩy GitHub; quy tắc cập nhật GitHub Chủ nhật 21:00 hoặc khi chủ dự án yêu cầu vẫn giữ nguyên.
- Phần source nội bộ và triển khai Sites được thực hiện sau khi báo cáo này được lưu.

## Giới hạn còn lại

- Biểu mẫu khởi tạo chưa tải ảnh bìa; truyện mới dùng trạng thái không có ảnh cho đến khi ảnh được bổ sung qua luồng media hiện có.
- Chương có thể lưu nháp khi chưa có MP3. Muốn xuất bản, quản trị viên vẫn phải tải MP3 hợp lệ.
- Tính năng dịch và tạo giọng trực tuyến vẫn cần cấu hình Alibaba Model Studio riêng; thay đổi này không cấu hình credential.
