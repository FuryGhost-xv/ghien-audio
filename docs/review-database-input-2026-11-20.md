# Báo cáo tối ưu nhập liệu và database bằng Ponytail — 20/11/2026

## Kết quả

Đã tối ưu các luồng lưu danh sách, cấu hình trang chủ, thông tin truyện, chương và đọc dashboard/thư viện. Giữ nguyên giao diện và chức năng. Không thêm bảng, migration, index, dependency, biến môi trường production hoặc lớp service/repository.

Base đã đồng bộ từ đúng Site: `6f54e5cd4ad0a70fb48bbf84268d047af55a818e`, bản công khai 15. Project: `appgprj_6ad9b1fa20a8819194dda408d0643cf7`. Bản làm việc: `ghien-audio-ponytail-20261119` trong workspace riêng, giữ nguyên checkout cũ.

### Số lượng truy vấn

| Luồng | Câu SQL trước → sau | Lượt gọi D1 trước → sau |
| --- | --- | --- |
| Thay 200 truyện trong danh sách | 402 → 4 | 3 → 3 |
| Lưu 200 ID cấu hình trang chủ, gồm ghi cấu hình/audit | 202 → 3 | 2 → 2 |
| Lưu metadata với thể loại chuẩn, tính cả xác thực | 5 → 4 | 4 → 3 |
| Đọc dashboard, tính cả xác thực | 8 → 8 | 8 → 4 |
| Lưu chương, chưa tính xác thực của caller | 7 → 7 | 5 → 4 |
| Đọc danh sách thư viện, chưa tính xác thực của caller | 2 → 2 | 2 → 1 |

Một lượt gọi batch có thể chứa nhiều câu SQL. Hai cột là hai số khác nhau; gom batch không làm giảm số câu SQL bên trong.

Số sau được kiểm chứng bằng spy trên D1 adapter trong regression tests; số trước đối chiếu code base và số phần tử đầu vào. Không tính bước chuyển dữ liệu một lần trong ensureCompactData, R2 hoặc HTTP phía trình duyệt vào số lượt D1. Riêng bộ đếm dashboard/metadata đã tính truy vấn xác thực.

Không đo latency production hoặc dùng số truy vấn để suy ra phần trăm tăng tốc. Hiệu quả được xác nhận là ít statement hơn, ít lượt gọi D1 hơn hoặc ít dữ liệu JSON phải lấy/parse hơn ở đúng luồng được sửa.

## Tệp thay đổi

| Tệp | Nội dung |
| --- | --- |
| `features/library/server/collections.ts` | Kiểm tra nhiều ID bằng một COUNT; thêm nhiều membership bằng một INSERT SELECT; batch hai truy vấn đọc |
| `features/catalog/server/home-config.ts` | Kiểm tra tối đa 200 ID bằng một JSON bind |
| `features/admin/server/admin.ts` | Batch dashboard; bỏ đọc toàn catalog với thể loại chuẩn; chỉ lấy trường genres khi cần |
| `features/admin/server/admin-chapters.ts` | Đọc kết quả lưu trong cùng batch/transaction |
| `db/compact-data.ts` | Batch ba truy vấn thống kê; không sửa logic chuyển dữ liệu |
| `shared/api/public-cache.ts` | Reload dữ liệu riêng tư không vô hiệu hóa request public đang chạy |
| `tests/integration/accounts-collections.test.ts` | Bulk 200, số query, UUID, đọc riêng theo chủ, danh sách rỗng, rollback khi lỗi |
| `tests/integration/admin.test.ts` | Số query, 200 ID, thể loại cũ, revision, audit, dữ liệu rỗng và race |
| `tests/integration/database-reads.test.ts` | Thống kê số lượng/marker và batch; loại bảng nội bộ |
| `tests/unit/performance-cache.test.ts` | Regression private reload/public cache |

## 1. Nhập nhiều truyện vào danh sách

Luồng giữ nguyên: chọn truyện trên EditItems → POST /api/collections → kiểm tra schema/chủ danh sách → loại ID trùng → xác minh truyện công khai → xóa/thêm trong một transaction → đọc lại danh sách.

Trước, từng ID đều có SELECT riêng:

```ts
if(ids.length){const found=await db.batch(ids.map(novelId=>db.prepare('SELECT id FROM novels WHERE id=? AND visible=1').bind(novelId)));if(found.some(r=>!r.results.length))throw new CollectionError('Có truyện không còn được xuất bản. Hãy tải lại danh mục.',404);}
```

Sau — `features/library/server/collections.ts`:

```ts
  if (ids.length) {
   const found = await db.prepare('SELECT COUNT(*) AS total FROM novels WHERE visible=1 AND id IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify(ids)).first<{total:number}>();
   if (found?.total !== ids.length) throw new CollectionError('Có truyện không còn được xuất bản. Hãy tải lại danh mục.',404);
  }
  const items = ids.map(novelId => ({id:crypto.randomUUID(),novelId}));
```

Trước, batch ghi có DELETE và tối đa 200 INSERT. Sau, cùng một DELETE và một INSERT SELECT:

```ts
   db.prepare('DELETE FROM reader_items WHERE collection_id IN(SELECT id FROM collections WHERE id=? AND listener=?)').bind(input.id,actor),
   ...(items.length ? [db.prepare("INSERT INTO reader_items(id,listener,novel_id,kind,collection_id) SELECT json_extract(item.value,'$.id'),c.listener,json_extract(item.value,'$.novelId'),'collection',c.id FROM collections c,json_each(?) item WHERE c.id=? AND c.listener=?").bind(JSON.stringify(items),input.id,actor)] : []),
```

Hai dòng trên vẫn nằm trong db.batch. Nếu INSERT lỗi, DELETE cũng rollback. Với danh sách rỗng, không tạo INSERT rỗng. UUID của từng membership vẫn tạo bằng crypto.randomUUID như trước.

Không ghép ID người dùng vào SQL. Mảng UUID hoặc membership được JSON.stringify rồi bind làm một tham số. Quyền chủ sở hữu vẫn được kiểm tra trong cả SELECT đầu vào và DELETE/INSERT. Truyện ẩn/không tồn tại bị từ chối trước khi xóa nội dung cũ.

Đọc danh sách cũng giữ nguyên hai SELECT và thứ tự hiển thị, nhưng chạy trong một db.batch thay vì hai lượt gọi riêng.

## 2. Lưu cấu hình trang chủ

Trước — `home-config.ts`: batch một SELECT cho từng ID:

```ts
if(config.ids.length){const existing=await db.batch(config.ids.map(id=>db.prepare('SELECT id FROM novels WHERE id=?').bind(id)));if(existing.some(result=>!result.results.length))throw new AuthError('Một truyện đã bị gỡ. Hãy tải lại danh sách.');}
```

Sau:

```ts
 if(config.ids.length){
  const existing=await db.prepare('SELECT COUNT(*) AS total FROM novels WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(config.ids)).first<{total:number}>();
  if(existing?.total!==config.ids.length)throw new AuthError('Một truyện đã bị gỡ. Hãy tải lại danh sách.');
 }
```

Giữ homeSchema, giới hạn 200, chặn ID trùng, revision và batch cập nhật/audit. Khi có ID thiếu, không ghi cấu hình hay audit. Query dùng khóa chính id hiện có, không cần thêm index. Truyện ẩn vẫn được xác minh tồn tại theo đúng hành vi cũ của cấu hình quản trị.

Cách truyền mảng này dùng tính năng có sẵn của D1: [Query JSON / json_each](https://developers.cloudflare.com/d1/sql-api/query-json/). Không tạo 200 placeholder; D1 quy định giới hạn tham số cho từng query trong [Limits](https://developers.cloudflare.com/d1/platform/limits/).

## 3. Lưu thông tin truyện

Trước — `admin.ts`: mỗi lần lưu đều tải và parse toàn bộ JSON của mọi truyện:

```ts
  const genreRows=await db.prepare('SELECT data FROM novels').all<{data:string}>();
  const allowedGenres=new Set([...standardGenres,...genreRows.results.flatMap(r=>(JSON.parse(r.data).genres||[]) as string[])]);
```

Sau:

```ts
  const allowedGenres=new Set(standardGenres);
  if(input.fields.genres.some(g=>!allowedGenres.has(g))){
   const genreRows=await db.prepare("SELECT json_quote(json_extract(data,'$.genres')) AS genres FROM novels").all<{genres:string}>();
   const storedGenres=genreRows.results.flatMap(row=>JSON.parse(row.genres)||[]);
   for(const genre of storedGenres)allowedGenres.add(genre);
  }
```

Nếu chỉ chọn thể loại chuẩn hoặc không chọn thể loại, bỏ hoàn toàn truy vấn catalog. Nếu có thể loại cũ tùy chỉnh, chỉ lấy genres, không lấy tên, mô tả, tag hay phần JSON khác.

json_quote giữ kết quả là JSON hợp lệ cả khi giá trị cũ là một chuỗi đơn; flatMap giữ cách xử lý cũ. Review đã phát hiện và sửa trường hợp SQL json_extract trả chuỗi không có dấu quote. Test bao gồm mảng, chuỗi cũ, null và thiếu trường genres. Thể loại tùy chỉnh trong truyện ẩn vẫn được chấp nhận; thể loại không có trong danh sách vẫn bị từ chối.

Luồng nhập form, trim tên, loại thể loại trùng, tạo patch/admin_overrides, kiểm tra revision, same-origin, quyền admin và audit không đổi.

## 4. Đọc dashboard và thống kê

`admin.ts` gom ba SELECT truyện/tổng số/audit vào một db.batch. Giữ nguyên SQL, LIMIT 1000 truyện, LIMIT 20 audit, thứ tự và dạng response. `db/compact-data.ts` cũng gom ba SELECT danh sách bảng/marker/tổng số vào một batch.

Dòng lấy kết quả thống kê:

```ts
 const tables = (rows.results as { name: string }[]).map(row => row.name);
 return {ready:state.results.length>0,tableCount:tables.length,tables,progressStorage:'device',completionStorage:'cloud',totals:counts.results[0]??null};
```

Tổng dashboard còn bốn lượt D1: xác thực, batch nội dung, đọc cấu hình trang chủ, batch thống kê. Không cache response tài khoản hoặc dashboard. Không sửa ensureCompactData và không thay cách lưu tiến độ local/cloud.

## 5. Đọc kết quả ngay trong batch lưu chương

Trước — `admin-chapters.ts`, sau khi batch ghi xong lại đọc riêng:

```ts
  const saved = await db.prepare('SELECT data,visible,revision FROM novels WHERE id=?').bind(novelId).first<{ data: string; visible: number; revision: number }>();
```

Sau, thêm SELECT này làm statement thứ tư, sau INSERT chương → refresh tổng chương → audit:

```ts
      db.prepare('SELECT data,visible,revision FROM novels WHERE id=?').bind(novelId),
```

Lấy kết quả đã đọc trong batch:

```ts
  const saved = result[3].results[0] as { data: string; visible: number; revision: number };
  return { novel: { ...JSON.parse(saved.data), visible: Boolean(saved.visible), revision: saved.revision }, message: input.published ? 'Đã xuất bản chương.' : 'Đã lưu bản nháp chương.' };
```

Giữ thứ tự các câu ghi vì refresh/audit đang dựa vào changes(). Nếu revision thay đổi sau bước xác minh, vẫn trả 409 và không lưu chương/audit. SELECT cuối trả snapshot cùng transaction, không phải trạng thái do lần ghi kế tiếp chen vào sau transaction.

## 6. Giữ cache public khi reload màn hình riêng tư

Sau — `shared/api/public-cache.ts`, thêm một guard trước generation++:

```ts
  if (path && !isPublicResource(path)) return;
```

Trước đây reload dashboard, profile hoặc collections vẫn tăng generation chung, khiến request catalog đang chạy không được lưu cache. Các đường dẫn riêng tư vốn không có trong cache nên không cần invalidation này.

POST thay đổi dữ liệu vẫn gọi invalidatePublicResources() không truyền path; reload public vẫn xóa cache như cũ. Không cache hay chia sẻ dữ liệu cá nhân. Regression test đã fail trước khi thêm guard và pass sau khi sửa.

## Review và đơn giản hóa

Đã review diff cuối. Có agent khác review độc lập các thay đổi thư viện, thống kê và admin; root kiểm tra các thay đổi cache của agent. Không còn phát hiện cần sửa sau các sửa lỗi trong quá trình review.

Giải pháp dùng SQL JSON và batch đã có. Không thêm lớp truy vấn, hàng đợi, cơ chế đồng bộ state, cache tài khoản hoặc dependency. Không bỏ validation, xử lý lỗi, phân quyền hoặc optimistic revision.

Không đổi frontend form hay CSS. Phần “nhập liệu” được tối ưu ở xử lý dữ liệu sau khi form gửi lên API, không viết lại giao diện.

## Kiểm thử

- `npm run typecheck`: exit 0 trên code cuối.
- `npm run lint`: exit 0, không warning.
- `npm run test:coverage`: **22 tệp, 226 test đạt**.
- Coverage: statements **90,59%**, branches **84,17%**, functions **94,37%**, lines **95,20%**.
- Sau khi tăng độ chặt của assertion dashboard: `npm test -- tests/integration/admin.test.ts` tiếp tục **14/14 đạt**.
- `node <Sites-plugin>/scripts/build-site.mjs`: exit 0, build thành công.
- `git diff --check`: exit 0.
- `npm run security:secrets` với Gitleaks 8.30.1: exit 0; không phát hiện secrets trong working tree và lịch sử 16 commit của source hiện tại.
- Các test mới kiểm tra số SQL/lượt D1, 200 ID, danh sách rỗng, UUID, ID trùng/ẩn/thiếu, quyền chủ, rollback, revision cũ/race, tổng chương, audit và cache.
- Test SQLite chạy trong memory, không có network tới dịch vụ AI/email.

Smoke test trực tiếp trên Worker local với database riêng `.qa/state`:

1. Đăng nhập fixture QA và mở dashboard: số truyện/trạng thái thống kê hiển thị đúng.
2. Chọn truyện ưu tiên, lưu cấu hình trang chủ: nhận thông báo thành công.
3. Sửa tên có khoảng trắng và thêm thể loại chuẩn: lưu thành công, tên chuẩn hóa được đọc lại trên dashboard.
4. Thêm chương nháp chưa có audio: nhận thông báo lưu thành công, chương xuất hiện trong danh sách.
5. Tạo danh sách có nhiều khoảng trắng: tên được chuẩn hóa.
6. Chọn hai truyện và lưu cùng lúc: danh sách đọc lại có đúng hai truyện.

Trường hợp 200 phần tử được kiểm tra bằng regression test SQLite; smoke browser dùng số lượng nhỏ trên Worker local. Không chạy toàn bộ suite Playwright, không benchmark latency production, không ghi fixture vào production.

Ảnh QA tại workspace cha: `database-input-qa-20261120.jpg` và `database-list-qa-20261120.jpg`.

## Git và triển khai

Báo cáo được viết trước bước đóng gói. Bản công khai lúc này vẫn là version 15; chưa tuyên bố phát hành bản mới. Khi công cụ Sites xác nhận kết quả, phiếu triển khai riêng sẽ được lưu tại `reports/database-input-publication-2026-11-20.md` trong workspace cha.

GitHub không cập nhật trong lượt này. Code/báo cáo dành cho source Sites nội bộ; phát hành và quyền truy cập vẫn theo các kiểm tra chấp thuận hiện hành. Không thay đổi audience của Site.

**Kết quả bước phát hành:** bộ duyệt tự động đã từ chối lệnh đóng gói/push trước khi tiến trình được khởi chạy. Lý do: đây là thay đổi nhập liệu/database mới, chưa có cho phép xuất bản cụ thể cho thay đổi này. Không đi vòng qua chặn. Code và báo cáo chỉ được lưu local; source nội bộ, database production và bản công khai 15 chưa thay đổi. Chờ chủ dự án cho phép phát hành.

**Cập nhật cho phép xuất bản:** chủ dự án sau đó đã xác nhận “Xuất bản bản tối ưu database”. Đã mở lại source bằng công cụ Sites và xác minh checkout vẫn đúng commit đã kiểm thử ae2d81f0e3430b634c1347403104a0b42a4f7126; source nội bộ chưa có thay đổi mới. Chỉ bổ sung ghi chú cho phép trong báo cáo, không sửa runtime hoặc test. Tiếp tục phát hành qua source Sites nội bộ; kết quả thực tế được ghi ở phiếu triển khai trong workspace cha sau khi Sites xác nhận. Không cập nhật GitHub.

Không đưa .qa, coverage, outputs, dist, node_modules, token hoặc secrets vào source. Database production không bị thay đổi schema hay nhập thêm dữ liệu.

