# Báo cáo sửa cập nhật dữ liệu và tách hai ảnh truyện — 07/12/2026

## 1. Yêu cầu và kết quả

- Khi đổi ảnh, chỉ cập nhật ảnh được chọn; giữ ảnh còn lại, lượt nghe, lượt theo dõi, thông tin và trạng thái hiển thị.
- Khi sửa thông tin, chỉ ghi các trường thực sự thay đổi; không ghi đè dữ liệu mới phát sinh trong lúc thao tác.
- Mỗi truyện có ảnh đại diện dọc và ảnh bìa ngang. Giữ nguyên ảnh hiện tại trong `coverUrl`; thêm trường `backgroundUrl` cho ảnh ngang.
- Dùng Ponytail: sửa trực tiếp các câu SQL và dùng lại component tải ảnh. Không thêm thư viện, bảng hoặc lớp repository.

Nguồn đầu lượt: Site `appgprj_6ad9b1fa20a8819194dda408d0643cf7`, phiên bản 40, commit `ac22a4b74ab61755c1112210ab8dc9369b054170`. Đã dùng helper Sites để xác minh checkout trùng nguồn nội bộ trước khi sửa.

## 2. Lỗi ghi đè xảy ra thế nào

Trước đây, thao tác đổi ảnh đọc toàn bộ JSON truyện, thay `coverUrl` trong bản sao rồi ghi toàn bộ JSON trở lại. Nếu người nghe hoàn tất chương giữa hai bước này, số mới trong database có thể bị thay bằng số cũ trong bản sao.

Ví dụ: quản trị đọc truyện có 100 lượt nghe → người nghe hoàn tất, database lên 101 → quản trị lưu ảnh kèm JSON cũ → tổng hiển thị bị trả về 100. Bản ghi hoàn tất riêng vẫn tồn tại, nhưng tổng lưu trong truyện bị cũ. Đây là lỗi đã tái hiện ở local, không phải kết luận đã làm mất lượt nghe trên production.

## 3. Đổi ảnh chỉ cập nhật một trường

Tệp: `features/admin/server/admin-covers.ts`.

Trước:

```ts
const after = { ...before, coverUrl }, overrides = { ...JSON.parse(row.admin_overrides), coverUrl };
db.prepare('UPDATE novels SET data=?,admin_overrides=?,revision=revision+1 WHERE id=? AND revision=?')
  .bind(JSON.stringify(after), JSON.stringify(overrides), novelId, revision);
```

Sau — trích code thực tế:

```ts
const field = kind === 'cover' ? 'coverUrl' : 'backgroundUrl';
const before = JSON.parse(row.data), imageUrl = '/api/media/' + key;
```

```ts
db.prepare('UPDATE novels SET data=json_set(data,?,?),admin_overrides=json_set(admin_overrides,?,?),revision=revision+1 WHERE id=? AND revision=?')
  .bind('$.' + field, imageUrl, '$.' + field, imageUrl, novelId, revision);
```

`json_set` đọc JSON hiện tại trong database ngay khi chạy lệnh, rồi thay đúng đường dẫn được chọn. `kind` chỉ có hai giá trị do router kiểm tra; đường dẫn và URL được bind bằng tham số. Không nhận tên trường tùy ý từ trình duyệt.

Batch gồm cập nhật ảnh → ghi audit nếu cập nhật thành công → đọc bản ghi hiện tại để trả về. Nếu revision đã đổi, trả HTTP 409 và xóa riêng file mới vừa tải nhưng không gắn thành công. Giữ cách xử lý lỗi database không rõ đã commit hay chưa: không tự xóa file có thể đã được tham chiếu.

Luồng thực hiện: quản trị chọn file → xem trước local → bấm nút lưu tương ứng → kiểm tra ADMIN, Origin, revision, MIME, bytes và kích thước ảnh → lưu file gốc R2 → cập nhật một trường D1 → trả truyện mới → cập nhật preview và cache giao diện.

## 4. Sửa thông tin không đụng tới ảnh và bộ đếm

Tệp: `features/admin/server/admin.ts`.

Trước: tạo `after={...before,...patch}` và `merged={...overrides,...patch}`, sau đó `UPDATE novels SET data=?,admin_overrides=?...`.

Sau — phần tạo tham số thực tế:

```ts
const entries = Object.entries(patch);
const setters = entries.map(() => '?,json(?)').join(',');
const values = entries.flatMap(([key, value]) => ['$.' + key, JSON.stringify(value)]);
```

```ts
db.prepare(`UPDATE novels SET
 data=${entries.length ? `json_set(data,${setters})` : 'data'},
 admin_overrides=${entries.length ? `json_set(admin_overrides,${setters})` : 'admin_overrides'},
 visible=?,revision=revision+1 WHERE id=? AND revision=?`)
 .bind(...values,...values,input.visible?1:0,novelId,input.revision);
```

`patch` chỉ chứa trường đã được schema cho phép và có giá trị khác bản đã lưu. `json(?)` giữ đúng kiểu mảng, chuỗi và `null`; không dùng `json_patch` vì `null` của kiểu patch đó có nghĩa là xóa trường. Danh sách thể loại, validation và kiểm tra revision vẫn được giữ. Chỉ đánh dấu mới cập nhật thì mới thêm `updatedAt` vào patch.

Audit chỉ ghi trước/sau của trường đã thay đổi, cộng trạng thái hiển thị nếu có. API đọc lại bản ghi trong cùng batch; không trả snapshot cũ chứa bộ đếm chưa cập nhật. Giữ hành vi revision hiện có khi bấm lưu dù không đổi nội dung.

## 5. Luồng đồng bộ publisher cũng cập nhật theo phạm vi

Tệp: `features/publishing/server/routes.ts`.

Trước đây UPSERT lấy `excluded.data` làm toàn bộ JSON mới rồi ghép override. Vì vậy trường chỉ có trên web hoặc không được nguồn gửi có thể bị mất.

Sau — trích code thực tế:

```ts
const metadataKeys=(['title','author','alternativeTitle','sourceLanguage','description','coverUrl','genres','tags','status','attribution','voiceName'] as const)
  .filter(key=>input.novel[key]!==undefined);
const metadataUpdates=metadataKeys.map(key=>{
 const path=`$.${key}`;
 const value=`CASE WHEN json_type(novels.admin_overrides,'${path}') IS NULL THEN json_extract(excluded.data,'${path}') ELSE json_extract(novels.admin_overrides,'${path}') END`;
 return `'${path}',${key==='genres'||key==='tags'?`json(${value})`:value}`;
}).join(',');
```

UPSERT dùng `json_set(novels.data,...)` với danh sách trên, giữ trường không được gửi như `backgroundUrl`, quyền nội dung và trạng thái riêng trên web. Tên đường dẫn SQL lấy từ danh sách cố định trong code. Override của quản trị vẫn ưu tiên, kể cả giá trị `null` hoặc mảng rỗng. `updatedAt` vẫn lấy thời điểm mới nhất.

Không lấy số lượt nghe/theo dõi từ nguồn để ghi đè dữ liệu của web. Truyện mới khởi tạo các bộ đếm bằng 0; sau đồng bộ chương, hàm `refreshNovelAudio` sẵn có tính số chương, số chương có audio, thời lượng và lượt nghe từ bảng nguồn trong cùng batch. Số theo dõi thực tế vẫn tính từ `reader_items`; không tạo tài khoản giả.

## 6. Hai loại ảnh trên giao diện

| Loại | Trường | Vị trí sử dụng | Kích thước khuyến nghị |
|---|---|---|---|
| Ảnh đại diện dọc | `coverUrl` | Thẻ truyện, poster trang chi tiết | 600 × 900 px, 2:3 |
| Ảnh bìa ngang | `backgroundUrl` | Banner trang chủ, thumbnail banner, nền trang chi tiết | 1600 × 900 px, 16:9 |

Không bắt buộc ảnh phải đúng số pixel khuyến nghị. Ảnh bìa mới phải rộng hơn cao. Ảnh đại diện cũ được giữ nguyên, không tự đổi tỉ lệ hoặc tạo bản thu nhỏ. Cả hai nhận JPG/PNG/WebP tối đa 8 MB, giữ kiểm tra ảnh tĩnh, tối đa 8192 px/cạnh và 40 triệu điểm ảnh.

Tệp `features/novels/components/cover.tsx` dùng lại component hiển thị:

```tsx
const url = (image === 'background' ? novel.backgroundUrl : novel.coverUrl) || '';
```

Tệp `features/admin/components/admin-novel-editor.tsx` dùng hai instance của `NovelCoverUpload`, instance thứ hai nhận `image="background"`. Component trong `features/admin/components/novel-cover.tsx` dùng endpoint tương ứng:

```tsx
fetch(`/api/admin/novels/${novel.id}/${image}`, {
  method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
  headers: { 'Content-Type': file.type, 'X-Novel-Revision': String(novel.revision) },
  body: file,
});
```

File chọn và lỗi riêng cho từng ô. Khóa thao tác trong lúc đang upload để tránh gửi hai lần với cùng revision. Đổi ảnh không làm mất nội dung đang soạn trong form.

`features/catalog/components/home-spotlight.tsx` và `features/novels/components/novel-detail.tsx` chuyển phần nền sang `image="background"`. Khi chưa có ảnh ngang, dùng nền trung tính; không kéo ảnh dọc làm nền. `app/globals.css` chỉ thêm kiểu preview ngang/trống và kiểu nền. Bố cục cột truyện/mobile giữ nguyên.

## 7. File và quyền truy cập

- `features/novels/types.ts`: thêm `backgroundUrl?: string | null`.
- `features/admin/server/routes.ts`: dùng cùng handler cho `/cover` và `/background`.
- `features/novels/server/media.ts`: ảnh public phải đang được `coverUrl` hoặc `backgroundUrl` của truyện hiển thị tham chiếu. Ảnh truyện ẩn chỉ xem qua endpoint admin có xác thực.
- `features/admin/components/admin.tsx`: lịch sử phân biệt đổi ảnh đại diện/ảnh bìa; lời dẫn tạo truyện đề cập cả hai ảnh.
- `docs/ARCHITECTURE.md`: bổ sung nơi quản lý hai ảnh và nguyên tắc ghi dữ liệu.

Không thêm migration, bảng, biến môi trường, API ngoài hoặc dependency. Không sửa dữ liệu production để tạo ảnh/test. Không tự xóa ảnh gốc cũ hoặc khôi phục bộ đếm production khi chưa có bằng chứng sai.

## 8. Review và đơn giản hóa

- Đã rà mọi vị trí ghi toàn bộ JSON truyện: sửa quản trị metadata, upload ảnh và publisher sync. Các luồng nghe/theo dõi đã ghi riêng hoặc dùng `json_set`; không thêm khóa toàn cục hay tăng revision mỗi lượt nghe.
- Một agent khác review độc lập phần ảnh, publisher, quyền media và UI. Review tìm thấy một rule CSS nền bị trùng; đã bỏ rule mới và dùng rule đang có. Agent đó không được tính là reviewer độc lập cho phần metadata do chính agent viết; phần này được root review.
- Giữ kiểm tra xung đột giữa các chỉnh sửa quản trị. Không thêm revision riêng cho từng ảnh hoặc cơ chế tự merge form vì chưa cần.
- Không đo hiệu năng để tuyên bố nhanh hơn. Kết quả chính là tránh ghi đè dữ liệu và phân biệt rõ hai loại ảnh.

## 9. Kiểm thử

- `npm run typecheck`: đạt.
- `npm run lint`: đạt, không warning.
- `npm run test:coverage`: 25 file, **395/395 tests đạt**. Statements 92.59%, branches 87.98%, functions 94.14%, lines 96.45%.
- Helper `build-site.mjs`: đạt. Vinext vẫn có thông báo thời gian plugin và một số route chưa được static analysis phân loại; không phải lỗi build.
- `npm run security:secrets`: không phát hiện secret trong cây nguồn và 142 commit đã quét.
- E2E: desktop **32 đạt, 2 bỏ qua** theo màn hình trong lượt rộng; `npm run test:e2e -- --project=mobile` **29 đạt, 4 bỏ qua, 1 timeout** ở mở dialog bộ lọc. Chạy riêng `npm run test:e2e -- --grep 'E-DISCOVER|E-FILTER-MOBILE'`: **3 đạt, 1 bỏ qua**, gồm lại ca bộ lọc đó và banner trên hai kích thước. Tất cả các luồng bị sửa đã đạt, nhưng không tuyên bố một lượt E2E toàn web ổn định 100% vì có ca mở dialog bị timeout không thường xuyên.

Regression quan trọng: hai người hoàn tất nghe và phát sinh follow giữa lúc upload ảnh vẫn giữ 2 lượt nghe và follow; đổi từng ảnh không đổi ảnh còn lại; metadata lưu `null` và mảng đúng kiểu; revision cũ bị 409 không ghi audit giả; ảnh truyện ẩn không truy cập public; publisher giữ ảnh ngang và dữ liệu riêng của web.

Test trình duyệt được mở rộng để tải cả hai ảnh lên truyện ẩn, mở lại, xuất bản, kiểm tra poster/nền đúng ảnh và không tràn form mobile. Test khám phá cũ lấy ảnh của thẻ đầu tiên dù danh sách có fixture khác đã được sửa để chọn đúng truyện theo ID; không bỏ kiểm tra ảnh tải thành công.

Banner được đối chiếu với `backgroundUrl` của truyện đang được chọn lấy từ catalog QA, thay vì giả định banner đầu luôn là `/favicon.svg`. Các bài test quản trị có thể thêm truyện mới vào danh sách trong cùng lượt chạy.

Các lượt trước kết quả cuối: lượt rộng đầu có 55 đạt, 1 timeout ở MP3 recovery, 3 bỏ qua theo loại màn hình và 9 chưa chạy; trong lúc đó build đã được gọi khi server QA còn hoạt động và gặp khóa `dist`/EPERM. Đã dừng server rồi build sạch thành công. Lượt tiếp theo và lượt chọn lọc phát hiện test thư viện bấm “Tạo danh sách” trước khi dữ liệu tải xong; đã sửa riêng `tests/e2e/full-coverage.spec.ts` để chờ trạng thái danh sách rỗng, rồi chọn nút trong header (trang có hai nút cùng tên). Không đổi code chức năng thư viện. Ca MP3 recovery đạt ở cả desktop/mobile khi chạy lại riêng. Không dùng các lượt chưa hoàn tất để tuyên bố toàn bộ test đạt.

Đã xem ảnh chụp hai khung upload ở desktop và mobile; ảnh giữ đúng vai trò dọc/ngang, nhãn và nút riêng, form không tràn ngang. Ảnh chụp và trace chỉ lưu trong thư mục QA bị gitignore.

Lượt chạy ghép desktop/mobile còn gặp giới hạn đăng nhập của tài khoản admin QA: database dùng chung, nhiều bài test đăng nhập cùng email vượt 10 lần/15 phút. Snapshot hiện đúng thông báo hạn chế và API trả 429. Không tăng giới hạn hoặc bỏ xác thực để cho test qua; chạy mobile riêng để `prepare-e2e.mjs` tạo lại database QA sạch. Desktop trong lượt ghép đã đạt toàn bộ 32 bài áp dụng. Khi tách mobile, các ca đăng nhập, theo dõi, quản trị và tạo audio đạt. Lần sau nên chạy hai project tách database/lượt gọi thay vì dồn đăng nhập vào cùng fixture. Ca mở bộ lọc mobile đạt khi chạy riêng mà không sửa code; đây vẫn là giới hạn độ ổn định của E2E, không bỏ hoặc nới assertion để che lỗi.

Mọi test dùng SQLite hoặc `.qa/state` cục bộ, không ghi dữ liệu người dùng thật.

## 10. Xuất bản và giới hạn

- Đã xuất bản **Sites v41**, deployment `appgdep_6b16e0ac099c81919940f8602bc6902d` trả `succeeded` ngày 07/12/2026. Giữ audience public và environment revision 33.
- URL: https://ghien-audio-moi.merindatyolariwin48b.chatgpt.site
- Source nội bộ đã lưu/push bằng helper Sites: `05144b5b6c0b2bec24a2c4b599c8e087f61b4993`.
- Biên nhận này bổ sung sau xuất bản, không đổi code đã build/kiểm thử. Bản commit nội bộ cũng mang theo biên nhận v40 đã có sẵn trong `docs/review-contact-links-2026-12-05.md`; đây chỉ là tài liệu của lượt trước, không phải sửa logic liên hệ.
- **Không cập nhật GitHub** trong lượt này; GitHub vẫn theo lịch hoặc yêu cầu riêng.

Các truyện cũ chưa có `backgroundUrl` cần quản trị tải ảnh ngang riêng. Không sao chép ảnh dọc sang trường ngang. Hai quản trị sửa cùng truyện với revision cũ vẫn cần tải lại nếu nhận 409. File R2 cũ được giữ theo hành vi hiện tại; dọn ảnh không còn tham chiếu là một tác vụ riêng, chưa thực hiện.
