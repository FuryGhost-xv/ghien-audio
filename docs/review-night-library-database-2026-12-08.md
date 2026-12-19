# Chuyển Thư Viện Sau Nửa Đêm vào database — 08/12/2026

## Yêu cầu và kết quả mã nguồn

Trang công khai có 9 truyện nhưng quản trị chỉ có 8 vì Thư Viện Sau Nửa Đêm và 150 chương được dựng bằng code, không có bản ghi database.

Bản sửa chuyển dữ liệu đó vào D1; trang chủ, tìm kiếm, chi tiết và quản trị cùng đọc database. Giữ nguyên ID/URL truyện, ID chương, tên, giới thiệu và ảnh đại diện. 150 chương vẫn không có audio. Ảnh bìa ngang để trống để chủ web tự gắn theo yêu cầu.

Trạng thái tại lúc ghi báo cáo trước đóng gói: kiểm thử và build đã đạt; chờ kết quả triển khai/xác minh live ở phần cuối.

## Tệp thay đổi và công dụng

| Tệp | Công dụng |
|---|---|
| `db/backfill-night-library.ts` | Chuyển một truyện và 150 chương vào D1 đúng một lần, trong một transaction. |
| `db/compact-data.ts` | Gọi bước chuyển dữ liệu trong luồng khởi tạo đã có, trước khi đánh dấu sẵn sàng. |
| `features/catalog/server/read-model.ts` | Bỏ phép ghép truyện giả vào catalog; đếm, phân trang, tìm kiếm từ bảng novels. |
| `features/novels/server/read-model.ts` | Chi tiết truyện luôn đọc D1, không trả riêng truyện mẫu. |
| `features/novels/server/chapter-demo.ts` | Đã xóa. |
| `features/novels/types.ts` | Bỏ cờ displayOnly. |
| `features/novels/components/novel-card.tsx`, `novel-detail.tsx` | Bỏ các nhánh UI riêng của truyện mẫu. Các chức năng dùng quyền và API hiện có. |
| `features/admin/server/admin-chapters.ts` | Lưu đúng DRAFT/UPCOMING/PUBLISHED; không biến chương chờ audio thành nháp khi sửa tên. |
| `features/admin/components/admin-novel-editor.tsx` | Hiển thị ba trạng thái rõ ràng; không gọi 150 chương trống là “đã phát hành”. |
| `features/novels/server/serialization.ts` | Chỉ trả audioUrl công khai cho chương đã xuất bản. |
| `tests/integration/night-library-backfill.test.ts` | Kiểm việc chuyển dữ liệu, lặp lại, chạy đồng thời, rollback, ẩn/sửa/xóa sau chuyển. |
| `tests/integration/upcoming-admin.test.ts` | Kiểm sửa trạng thái, đầu vào mâu thuẫn, audio chưa xuất bản. |
| `tests/e2e/night-library.spec.ts` | Kiểm UI quản trị, sửa tên và hai nhóm chương trên desktop/mobile. |
| `tests/api/routes.test.ts`, `tests/integration/public-content.test.ts`, `tests/support/storage.ts` | Cập nhật test để catalog chỉ gồm dữ liệu DB; dữ liệu test thông thường độc lập với backfill production. |

## 1. Trước và sau: nguồn dữ liệu

Trước, `features/novels/server/read-model.ts` có:

```ts
const demo = readChapterDemo(novelId);
if (demo) return demo;
```

Nhánh này bỏ qua database, nên sửa/ẩn trên quản trị không thể áp dụng.

Sau, truyện được đọc bằng truy vấn chung:

```ts
db.prepare('SELECT data FROM novels WHERE id=? AND visible=1')
  .bind(novelId)
```

Catalog trước đây dùng CTE cộng một dòng giả với `UNION ALL`; hiện đếm trực tiếp:

```ts
return db.prepare('SELECT COUNT(*) AS total FROM novels WHERE visible=1');
```

Vì không còn cộng thêm dữ liệu ngoài DB, truyện chỉ xuất hiện một lần. Truyện đã ẩn không tự hiện lại qua một nhánh code đặc biệt.

## 2. Chuyển dữ liệu một lần

`db/backfill-night-library.ts` dùng ID cũ:

```ts
const marker = 'night_library_database_v1';
const novelId = '8f034d17-114d-48bd-a9fd-1bcaf0000150';

if (await db.prepare('SELECT key FROM site_settings WHERE key=?')
  .bind(marker).first()) return;
```

Cùng một D1 batch có ba lệnh: thêm truyện, thêm 150 chương, ghi marker hoàn tất.

Đoạn SQL thực tế tạo chương:

```sql
WITH RECURSIVE numbers(n) AS (
  VALUES(1) UNION ALL SELECT n+1 FROM numbers WHERE n<150
)
INSERT INTO chapters(id,novel_id,data,audio_key,managed_by,revision)
SELECT printf('8f034d17-114d-48bd-a9fd-%012d',n),?,
  json_object('id',printf('8f034d17-114d-48bd-a9fd-%012d',n),
    'novelId',?,'number',n,'title','Chương '||n,
    'status','UPCOMING','durationSeconds',0,'publishedAt',NULL),
  '','cloud',1 FROM numbers
WHERE NOT EXISTS(SELECT 1 FROM site_settings WHERE key=?)
```

- `audio_key=''`: không giả mạo đường dẫn MP3.
- `managed_by='cloud'`: quản trị web có thể sửa các chương này.
- Guard marker nằm trong các lệnh INSERT để hai request khởi tạo đồng thời không tạo trùng.
- Nếu trùng ID ngoài dự kiến, batch rollback toàn bộ; không dùng UPDATE/REPLACE ghi đè truyện khác.
- Marker được giữ trong DB. Chạy lại không sửa tên, ảnh, số liệu hoặc tạo lại chương đã bị xóa.
- Không tạo bảng, không đổi schema, không sửa các migration đã áp dụng. Đây là backfill dữ liệu riêng, theo cơ chế khởi tạo có sẵn.
- Không thêm endpoint SQL, quyền truy cập hay dependency.

Tại `db/compact-data.ts`:

```ts
await initializeCompactData(db);
await backfillNightLibrary(db);
readiness.add(db);
```

Chỉ đánh dấu sẵn sàng sau khi chuyển thành công; lỗi tạm thời được thử lại ở request sau. Kiểm tra marker thêm một truy vấn khi một binding D1 chưa được ghi nhận sẵn sàng; không chạy lại 150 INSERT ở mỗi lần tải trang.

## 3. Sửa chương sắp ra mắt không làm mất chương

Trước, mọi lần lưu dùng:

```ts
status: input.published ? 'PUBLISHED' : 'DRAFT'
```

Vì vậy UPCOMING bị chuyển thành DRAFT dù chỉ sửa tên.

Sau, `features/admin/server/admin-chapters.ts`:

```ts
const status = input.status ??
  (input.published ? 'PUBLISHED' :
    old?.status === 'UPCOMING' ? 'UPCOMING' : 'DRAFT');
```

API giữ trường `published` để client cũ tiếp tục dùng; UI mới gửi thêm `status`. Dữ liệu mâu thuẫn giữa hai trường bị từ chối.

UI có một state `status`, không thêm state boolean song song:
- Bản nháp: chỉ quản trị xem.
- Sắp ra mắt: hiển thị tên chương, chưa nghe được.
- Xuất bản: bắt buộc có audio hợp lệ.

Revision, kiểm tra quyền ADMIN, nguồn request, quyền sở hữu file và audit hiện có giữ nguyên.

## 4. Audio công khai

`features/novels/server/serialization.ts`:

```ts
const data: Chapter = JSON.parse(row.data);
return {
  ...data,
  audioUrl: data.status==='PUBLISHED' && row.audio_key
    ? '/api/media/'+row.audio_key
    : null
};
```

Nếu admin đã gắn audio nhưng giữ chương ở UPCOMING, public vẫn không nhận đường dẫn phát. Admin vẫn nghe thử bằng endpoint riêng đã có.

## Luồng sau thay đổi

Lần đọc đầu sau triển khai → khởi tạo D1 → kiểm marker → transaction thêm truyện/150 chương/marker → catalog và quản trị cùng đọc bảng novels/chapters.

Lần đọc tiếp theo → dữ liệu DB hiện tại → không dựng thêm truyện trong code.

Admin sửa chương → kiểm quyền/revision → lưu trạng thái rõ ràng → tính lại tổng chương hiện ra/tổng audio trong cùng transaction → public nhận dữ liệu mới.

## Review và đơn giản hóa

Đã tự review diff cuối. Không còn phát hiện cần xử lý trong phạm vi này.
- Bỏ fixture runtime, cờ displayOnly, phép UNION và các nhánh UI đặc biệt.
- Tận dụng site_settings và luồng khởi tạo sẵn có.
- Dữ liệu chuyển nằm trong một file nhỏ, không tạo framework nhập dữ liệu hoặc chức năng quản trị tạm.
- Phát hiện và sửa hai vấn đề liên quan: UPCOMING bị thành DRAFT khi lưu; audio chưa xuất bản có thể nhận audioUrl từ serializer.
- Hai tác vụ phụ đã review phần code do mình sửa. Lượt review độc lập toàn diff không hoàn thành do giới hạn công cụ; không coi đó là một lần review độc lập đạt.
- File `docs/review-scoped-updates-images-2026-12-07.md` có ghi nhận triển khai từ tác vụ trước được giữ nguyên; không phải thay đổi chức năng của tác vụ này.

## Kiểm thử thực tế

| Kiểm tra | Kết quả |
|---|---|
| `npm test` | 27 tệp, **410/410 pass**. |
| `npm run typecheck` | Pass. |
| `npm run lint` | Pass. |
| `npm run security:secrets` với GITLEAKS_BIN trỏ binary sẵn có | Không phát hiện secret; quét cây nguồn và 143 commit. |
| `node <sites-plugin>/scripts/build-site.mjs` | Build production thành công. |
| E-ADMIN-SEARCH, E-GENRE-LINK desktop | 2/2 pass. |
| E-NIGHT-LIBRARY desktop và mobile | 2/2 pass. |
| `git diff --check` | Pass. |

E2E chỉ dùng `.qa/state` và `127.0.0.1:3011`, không viết dữ liệu test lên production.
Lần E2E đầu bị thiếu cấu hình đường dẫn browser; đã dùng browser có sẵn tại tools/playwright. Một selector test getByLabel không khớp select; đổi sang getByRole('combobox') theo tên truy cập thực tế, sau đó cả desktop/mobile đạt. Không sửa chức năng để né test.

## Giới hạn và triển khai

- Chương vẫn trống, không có file audio, nút phát bị khóa.
- Không tự gắn ảnh bìa ngang vì chủ web đã chọn thao tác thủ công.
- Ảnh đại diện và URL hiện có được giữ.
- Không đo hoặc tuyên bố tăng tốc tải trang.
- Đóng gói/push vào kho nguồn nội bộ Sites; **không cập nhật GitHub** trong tác vụ này.
- Kết quả triển khai và kiểm tra database công khai được bổ sung dưới đây sau khi công bố.
