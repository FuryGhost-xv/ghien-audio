# Báo cáo code: tải ảnh bìa trong quản trị

Ngày 28/11/2026. Dùng Ponytail: dùng editor hiện có cho truyện mới và cũ, giữ file gốc, lưu URL trong dữ liệu truyện có sẵn.

## 1. Lỗi và kết quả cần có

Form tạo truyện chỉ có tên, tác giả và ngôn ngữ. Form sửa chỉ có metadata, thể loại và chương audio; chưa có input/API cho quản trị viên tải bìa. Cơ chế upload ảnh trước đây chỉ dành cho publisher đồng bộ từ ngoài website. Media công khai từ chối truyện ẩn, nên không thể dùng URL đó làm preview cho truyện vừa tạo.

Giữ luồng hiện tại: **Thêm truyện → Tạo truyện ẩn → editor tự mở → chọn và lưu ảnh bìa**. Truyện cũ mở cùng editor qua **Chỉnh sửa → Thông tin truyện**. Không tạo form/quy trình quản lý truyện thứ hai.

## 2. Giao diện và preview

Tệp mới `features/admin/components/novel-cover.tsx` chứa hai thành phần liên quan trực tiếp:

- `AdminCover`: dùng lại `Cover`, chỉ đổi URL ảnh R2 sang đường xem riêng cho ADMIN. Ảnh URL tĩnh giữ nguyên.
- `NovelCoverUpload`: input file chuẩn, xem trước bằng blob URL, nút **Lưu ảnh bìa**, xử lý lỗi/thử lại. Nhận JPEG/PNG/WebP tối đa 8 MiB, gợi ý 1200×1600 (3:4), không bắt buộc cắt/thu nhỏ.

```tsx
const coverUrl = novel.coverUrl?.startsWith('/api/media/covers/')
  ? `/api/admin/novels/${novel.id}/cover?revision=${novel.revision}`
  : novel.coverUrl;
return <Cover novel={{ ...novel, coverUrl }} className={className} eager={eager} />;
```

`features/admin/components/admin.tsx` và `admin-novel-editor.tsx` thay các vị trí `Cover` trong quản trị bằng `AdminCover`: danh sách, ưu tiên, xem trước và đầu editor. Bìa truyện ẩn vì vậy vẫn hiện đúng. Query revision giúp đổi ảnh hiển thị ngay, không tái dùng ảnh vừa cache.

Trước, `NovelInformation` bắt đầu ngay bằng input tên truyện. Sau, thêm:

```tsx
<NovelCoverUpload novel={novel} disabled={busy}
  onBusyChange={active => { setBusy(active); if (active) { setFailure(''); setMessage(''); } }}
  onSaved={updated => { onSaved(updated); setMessage('Đã cập nhật ảnh bìa.'); }} />
```

Upload và lưu metadata dùng chung `busy`, tránh hai thao tác ghi cùng revision. Sau upload chỉ cập nhật novel/revision ở parent; state draft tên/mô tả vẫn giữ. Ảnh lưu bằng nút riêng; **Lưu thông tin** vẫn lưu metadata. Khi lỗi giữ file để thử lại. Request được hủy khi đóng editor để callback không mở lại editor; việc hủy ở browser không bảo đảm hoàn tác nếu server đã lưu xong.

Blob preview được revoke khi thay file hoặc unmount. Không canvas, resize, nén lại hoặc tạo ảnh dẫn xuất. CSS thêm nhóm `.admin-cover-*`, bố cục một cột trên mobile. Lịch sử dùng nhãn **Đổi ảnh bìa** và tên truyện.

## 3. API dùng body ảnh gốc

Tệp `features/admin/server/routes.ts` nhận endpoint ảnh trước nhánh đọc JSON:

```ts
const coverPath = path.match(/^admin\/novels\/([a-f0-9-]+)\/cover$/);
if (coverPath) {
  const user = await requireAdmin(db);
  if (method === 'POST') return Response.json(await uploadNovelCover(db, audio, request, user, coverPath[1]), { headers: { 'Cache-Control': 'private, no-store' } });
  return readNovelCover(db, audio, request, coverPath[1]);
}
```

Browser gửi raw File, không base64 hoặc JSON chứa ảnh:

```ts
headers: { 'Content-Type': file.type, 'X-Novel-Revision': String(novel.revision) },
body: file,
```

Tệp mới `features/admin/server/admin-covers.ts` kiểm tra quyền ADMIN, SameOrigin, UUID, revision bắt buộc (0 hợp lệ), MIME, dung lượng đọc thực tế tối đa 8 MiB. Không chỉ tin Content-Length hoặc đuôi file. Parser kiểm tra chữ ký/cấu trúc PNG/JPEG/WebP, từ chối animation và ảnh quá 8192 px mỗi cạnh hoặc 40 triệu pixel. Đây là kiểm tra header/cấu trúc, không phải decoder pixel hoàn chỉnh hoặc bộ xác minh CRC.

## 4. Lưu trữ và chống ghi đè

File gốc giữ nguyên trong R2, key riêng mỗi lượt: `covers/<novelId>/<64 ký tự hex>.<jpg|png|webp>`. Database chỉ lưu URL và audit; không lưu bytes ảnh.

```ts
const after = { ...before, coverUrl }, overrides = { ...JSON.parse(row.admin_overrides), coverUrl };
```

Trong một D1 batch, UPDATE có điều kiện `WHERE id=? AND revision=?`, tăng revision, ghi audit `novel.cover` khi UPDATE thành công và đọc novel mới. Không thay visibility, tên/mô tả hoặc lượt nghe. Nếu revision đổi trong lúc upload, trả 409 và chỉ xóa object mới của lần thất bại. Không xóa ảnh cũ.

Ghi `admin_overrides.coverUrl` để ảnh chọn trên web được ưu tiên khi đồng bộ. Review độc lập phát hiện endpoint riêng `POST /api/sync/cover` trước đây vẫn ghi đè trực tiếp, dù `/api/sync` đã giữ override; đã sửa cả đường này và thêm regression test.

Biểu thức chọn bìa trong UPDATE của `features/publishing/server/routes.ts`:

```sql
CASE WHEN json_type(admin_overrides,'$.coverUrl') IS NULL
THEN ? ELSE json_extract(admin_overrides,'$.coverUrl') END
```

Đọc override và cập nhật trong cùng statement; không thêm một lượt đọc DB rồi mới ghi. Không có override thì giữ cách publisher cập nhật như trước.

## 5. Đọc ảnh và làm mới

- GET/HEAD `/api/admin/novels/:id/cover`: ADMIN xem bìa hiện tại kể cả truyện ẩn; kiểm key đúng truyện, `private, no-store`, `nosniff`.
- `/api/media/covers/...`: giữ kiểm tra truyện hiển thị và URL đang được tham chiếu. Ảnh cũ không tự thành URL công khai sau khi đổi bìa.
- `features/novels/domain/media-keys.ts`: bổ sung đuôi jpg/png, helper `coverContentType` dùng chung cho private/public reader và publisher upload. WebP cũ tiếp tục hoạt động.
- `features/novels/server/media.ts`, `features/publishing/server/routes.ts`: trả/lưu MIME đúng định dạng, không hardcode WebP cho JPG/PNG.
- Giữ cơ chế invalidation có sẵn: server làm mới snapshot sau admin POST thành công; client gọi `invalidatePublicResources()` sau upload.

Không thêm bảng, migration, dependency, worker phụ hoặc job nền. Sharp chỉ dùng trong công cụ/test có sẵn để tạo fixture; không đưa Sharp vào Worker upload.

## 6. Review và kiểm thử

Root đọc diff frontend/backend và giữ phạm vi ảnh bìa. Agent frontend review độc lập phần backend do agent khác viết; phát hiện đường `sync/cover` bỏ qua override cần sửa. Root còn thêm nhãn truy cập rõ cho textarea mô tả để thao tác và kiểm thử không phụ thuộc nội dung hiện có.

`tests/integration/admin-covers.test.ts` dùng SQLite/R2 adapter và ảnh raster thật: ba MIME/bytes gốc, role/Origin, kích thước, revision 0/thiếu/stale, preview private, media public/HEAD, race khi UPDATE, audit/override và publisher.

`tests/e2e/admin-covers.spec.ts` dùng QA cục bộ: tạo truyện ẩn, tải cả PNG/JPG/WebP, đối chiếu bytes, mở lại editor/danh sách, xuất bản, ảnh hiện ngoài web; thay bìa truyện cũ, giả lập lỗi upload và thử lại, giữ draft mô tả. Chạy thêm luồng admin metadata/chương MP3 và tìm kiếm quản trị hiện có trên desktop/mobile.

Lần E2E đầu có 4 lỗi: APIRequestContext không tự gửi secure cookie QA qua HTTP loopback, và selector nhãn mô tả chưa rõ. Đã truyền đúng cookie phiên QA cho HTTP kiểm tra private và đặt aria-label cho mô tả; không nới quyền endpoint hoặc sửa cookie production để làm test qua.

| Kiểm tra bản cuối | Kết quả |
|---|---|
| `npm test -- --reporter=dot` | PASS: 24 tệp, 297 tests |
| `npm run typecheck` | PASS |
| `node <Sites plugin>/scripts/build-site.mjs` | PASS |
| E2E theo lệnh bên dưới | PASS: 8/8 desktop/mobile, 32,6 giây |
| `npm run security:secrets` với Gitleaks 8.30.1 có sẵn | PASS: working tree và lịch sử 129 commits, không phát hiện secret |
| `git diff --check` | PASS |

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = '<workspace>\tools\playwright'
npm run test:e2e -- tests/e2e/admin-covers.spec.ts tests/e2e/full-coverage.spec.ts tests/e2e/admin-search-simple.spec.ts --grep 'E-ADMIN-COVER|E-ADMIN:|E-ADMIN-SEARCH'
```

Root đã đọc diff cuối; reviewer độc lập xác nhận finding sync/cover đã xử lý và không còn phát hiện cần sửa. Giữ nguyên auth để xử lý 401 trong test; private image trong browser và API kiểm tra với cookie QA đều đạt. Không dùng database production để tạo truyện/ảnh QA.

## 7. Giới hạn và triển khai

Ảnh cũ được giữ trên R2. Lỗi database chưa xác định kết quả có thể để lại object mới chưa tham chiếu; giữ file để tránh xóa ảnh có thể đã commit. Không bổ sung hệ thống dọn file nền trong yêu cầu này.

Hiện web dùng ảnh bìa cho cả nền; không thêm trường ảnh nền riêng. Kích thước 3:4 là khuyến nghị, hiển thị có thể crop bằng CSS nhưng file không bị sửa. Hướng dẫn cập nhật trong `docs/IMAGE-STANDARDS.md`.

Base source nội bộ `2c08e41f6829a0e615c9096295fc296ff31992a6`, Site version 27, project `appgprj_6ad9b1fa20a8819194dda408d0643cf7`. Xuất bản qua source nội bộ Sites; không đẩy GitHub ngoài lịch hoặc khi chưa được yêu cầu. Không đổi secret, tài khoản hoặc dữ liệu cũ.
