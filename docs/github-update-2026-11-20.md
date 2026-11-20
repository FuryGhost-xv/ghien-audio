# Note cập nhật GitHub Ghiền Audio — 20/11/2026

## 1. Bản được cập nhật và cách giữ lịch sử

Chủ dự án yêu cầu cập nhật GitHub. Source đã mở lại từ đúng Site **appgprj_6ad9b1fa20a8819194dda408d0643cf7** trước khi so sánh. Mốc nguồn đang chạy version 16:

```text
09115f82c45db9b36b204e867a0079bfbbe0af6d
```

Kho GitHub đã xác minh: **FuryGhost-xv/ghien-audio**, private, có quyền push. Nhánh mặc định main ở `f321e999f08899f107399b4617f07b577ee7fb54` là monorepo cũ. Nhánh codex/site-ui ở `cfb4bb0f3861beff9f6459084398e69e6b99e110` ngày 14/10/2026 là Site thử nghiệm cũ.

Phiếu đồng bộ cũ ghi `df8b5231d5f710c2cacd658084a7ff34ebf34511` ngày 13/10/2026; lần này dùng cfb4bb0 mới hơn đang có thực tế trên GitHub làm mốc đối chiếu. Chưa có lần GitHub sync thành công của Site mới được ghi trong các báo cáo 22/10–20/11.

Không có merge-base giữa source Site mới và hai nhánh GitHub cũ. Vì đây là hai dự án riêng, không ghép tree, không merge unrelated histories và không thay ref của nhánh cũ. Lần cập nhật dùng nhánh mới **codex/ghien-audio-current**, bắt đầu từ lịch sử source Site hiện tại. main, codex/site-ui và phần Vite/monorepo cũ vẫn giữ nguyên.

Đây là snapshot source hoàn chỉnh lần đầu cho Site mới. Chênh lệch tree với Site thử nghiệm cfb4bb0 gồm 243 tệp, khoảng +7.671/−12.795 dòng; đây chỉ là đối chiếu hai tree, không phải diff có chung tổ tiên. Các tệp cũ không bị xóa khỏi nhánh cũ.

Nhánh mới chứa 297 tệp đã có trong source Site, cộng README và note này. Một ghi chú lịch sử vận hành được ẩn email quản trị trong tip mới. Không sửa runtime, schema hay dependency trong lượt GitHub update này.

## 2. Site riêng và dữ liệu mẫu được chủ dự án yêu cầu

**Vị trí:** .openai/hosting.json; features/admin/server/admin.ts; drizzle/0012_seed_sample_novels.sql; drizzle/0013_sample_cover_urls.sql.

Trước, GitHub codex/site-ui còn định danh Site thử nghiệm:

```json
{
  "d1": "DB",
  "r2": "BUCKET",
  "project_id": "appgprj_6abd46ead8d08191b5b8579454042a96"
}
```

Sau, manifest Site hiện tại:

```json
{
  "d1": "DB",
  "r2": "BUCKET",
  "project_id": "appgprj_6ad9b1fa20a8819194dda408d0643cf7"
}
```

Giữ tên binding để module đọc D1/R2 tiếp tục làm việc. Site mới có kho dữ liệu riêng; không sao chép database, tài khoản, audio hoặc lượt theo dõi của prototype.

Đã bỏ nhánh nạp catalog mẫu của prototype. Trước, admin.ts có import và endpoint:

```ts
import { importPreviewNovels, restorePreviewNovels } from './preview-import';
```

Sau, chức năng quản trị dùng truyện được tạo thật qua form và API. Các truyện/bìa mẫu sau này là nội dung mới được chủ dự án yêu cầu, nằm trong migrations và public/covers/samples; không phải dữ liệu trích từ database người dùng.

Bìa chuẩn WebP 1200×1600 px, tỉ lệ 3:4. scripts/normalize-cover.mjs chuẩn hóa ảnh trước khi đăng; quy chuẩn đầy đủ trong [IMAGE-STANDARDS.md](IMAGE-STANDARDS.md). Không tái áp dụng các biến thể thu nhỏ ảnh từng bị yêu cầu bỏ ở prototype.

## 3. Tạo truyện, chương và studio online

**Vị trí:** features/admin/server/admin.ts; admin-chapters.ts; features/production/components/studio.tsx; features/production/server; drizzle/0014_online_production_studio.sql.

GitHub Site cũ chưa có module features/production. Snapshot mới có form tạo truyện ẩn, nhập/sửa thông tin, thêm chương nháp hoặc audio, kiểm tra revision và audit.

Đoạn tạo truyện hiện tại:

```ts
 if(path==='admin/novels'&&request.method==='POST'){
  const input=newNovel.parse(raw),id=crypto.randomUUID(),now=new Date().toISOString();
```

Dữ liệu mới được INSERT với visible=0; tạo xong quản trị viên tiếp tục sửa thông tin/chương. Chương có thể lưu nháp khi chưa có audio; xuất bản yêu cầu audio hợp lệ và thời lượng.

Studio online được chặn ở server, không chỉ ẩn nút trên giao diện:

```ts
  if (path !== 'admin/production') return;
  const user = await requireAdmin(db);
```

Với POST, route kiểm tra same-origin rồi đọc JSON có giới hạn trước khi gọi productionAction. Luồng: nhập văn bản → chia đoạn → dịch → cho người quản trị sửa bản dịch → tạo các phần audio → ghép/phát hành vào chương. Schema lưu dự án/đoạn văn/phần audio để theo dõi trạng thái và tiếp tục khi lỗi.

Provider thực tế của runtime hiện tại, trong features/production/types.ts:

```ts
export type TranslationProvider='groq'|'gemini';
export type SpeechProvider='azure'|'google';
```

Đây là Gemini/Groq và Azure Speech/Google Cloud TTS. Một số tên migration lịch sử còn nhắc CosyVoice; không sửa migration đã phát hành để đổi tên. API key lấy ở môi trường server, không có trong GitHub.

Test AI/email dùng transport giả lập. Lượt GitHub update không gọi dịch vụ trả phí hoặc xác minh key production.

## 4. Hiển thị, lọc và tải dữ liệu công khai

**Vị trí:** features/catalog/components; features/catalog/domain/catalog-filters.ts; shared/hooks/use-resource.ts; shared/api/public-cache.ts; features/catalog/server/home-snapshot-cache.ts.

Giao diện mới giữ điều hướng trang chủ/tất cả truyện, bộ lọc nhiều thể loại và trạng thái; chọn điều kiện là bản nháp, bấm Lọc mới áp dụng. Tên truyện khớp được ưu tiên trước sắp xếp trong nhóm kết quả. Bộ lọc còn ba trạng thái hiển thị, trong khi trạng thái quản trị vẫn có thể có PAUSED cho dữ liệu truyện.

Một nguồn cấu hình hiện tại:

```ts
export const filterStatuses = {ONGOING:'Đang cập nhật',COMPLETED:'Trọn bộ',UPCOMING:'Sắp ra mắt'} as const;
```

Hook cũ trên GitHub khởi tạo data=null và fetch sau mount, có tham số polling. Hook hiện tại nhận initialData từ SSR, dùng cache public giới hạn và ghép request đồng thời:

```ts
export function useResource<T>(path: string, options?: ResourceOptions<T>) {
  const initialData = options?.initialData;
```

Không cache dữ liệu tài khoản/library. Cache browser public có TTL 10 giây; home snapshot server có TTL 5 giây. Mutation vẫn invalidation để không giữ catalog cũ sau sửa.

Một lỗi cache đã sửa: reload màn hình riêng tư trước đây tăng generation chung, khiến request catalog đang chạy không lưu cache. Guard tại public-cache.ts:

```ts
  if (path && !isPublicResource(path)) return;
```

Bỏ polling vì mọi caller hiện tại không dùng chu kỳ khác 0. Giữ abort/reload/chống response cũ. Đây là giảm xử lý không cần thiết; không có benchmark để khẳng định toàn website tải dưới 1 giây.

AccountMenu hiện dùng Link đến /account; readiness/session và tải dữ liệu được xử lý ở đúng lớp. Giữ chức năng đăng ký/đăng nhập/khôi phục mật khẩu, không mang tài khoản hoặc mail credentials vào source snapshot.

## 5. Theo dõi, thư viện, báo lỗi và chương hiển thị

**Vị trí:** features/library; features/chapter-reports; features/novels/domain/chapter-groups.ts; features/novels/server/chapter-demo.ts.

Thẻ truyện dùng tim/theo dõi và số lượng. Thư viện/danh sách gắn với chủ tài khoản; tiến độ đang nghe vẫn lưu trên thiết bị, chỉ nghe xong mới ghi cloud.

Báo lỗi chương dùng tối đa ba slot trong bảng chapter_reports. Lượt thứ tư vẫn trả thông báo thành công nhưng không thêm bản ghi/thông báo khác. Khóa chính và CHECK ở database bảo vệ giới hạn; quyền người báo và xử lý admin được kiểm tra ở API.

Chương được chia theo khoảng 100 để chọn nhóm; chương 0 nghe thử có nhóm riêng. Quy tắc nhóm hiện tại:

```ts
    const start = number === 0 ? 0 : Math.floor((number - 1) / 100) * 100 + 1;
```

Truyện “Thư Viện Sau Nửa Đêm” có 150 chương chỉ để hiển thị theo yêu cầu chủ dự án:

```ts
const chapterCount = 150;
```

Các chương được tạo trong response với audioUrl:null và status UPCOMING. Đây là fixture hiển thị có chủ đích, không phải 150 bản audio thật và không phải dữ liệu xuất từ tài khoản người dùng.

## 6. Ponytail: bỏ code không dùng và dùng một nguồn định nghĩa

**Vị trí:** shared/hooks/use-resource.ts; features/library/components/collection.tsx; app/library/page.tsx; app/following/page.tsx; features/catalog/types.ts; catalog/server/read-model.ts.

Đã bỏ wrapper CollectionView/nhánh library không thể chạy trong LegacyCollectionView. Trang /library render LibraryView, /following render FollowingView trực tiếp. Tái sử dụng CatalogPage/RankingData thay khai báo trùng. SQL xếp hạng đặt một lần trong rankingStatement và dùng chung cho API/homepage.

Đã dọn các primitive/dependency không dùng ở source Site hiện tại, giữ các thành phần đang import. Không thêm abstraction dự phòng hoặc đổi toàn bộ kiến trúc.

Chi tiết code: [review-ponytail-simplification-2026-11-19.md](review-ponytail-simplification-2026-11-19.md).

## 7. Tối ưu nhập liệu và database

**Vị trí:** features/library/server/collections.ts; features/catalog/server/home-config.ts; features/admin/server/admin.ts; admin-chapters.ts; db/compact-data.ts.

Trước, từng ID của cấu hình trang chủ đều có một SELECT:

```ts
if(config.ids.length){const existing=await db.batch(config.ids.map(id=>db.prepare('SELECT id FROM novels WHERE id=?').bind(id)));if(existing.some(result=>!result.results.length))throw new AuthError('Một truyện đã bị gỡ. Hãy tải lại danh sách.');}
```

Sau, dùng một mảng JSON được bind:

```ts
  const existing=await db.prepare('SELECT COUNT(*) AS total FROM novels WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(config.ids)).first<{total:number}>();
  if(existing?.total!==config.ids.length)throw new AuthError('Một truyện đã bị gỡ. Hãy tải lại danh sách.');
```

Lưu danh sách cũng kiểm tra ID bằng một COUNT, rồi xóa/thêm trong cùng batch bằng INSERT SELECT json_each. Giữ UUID, giới hạn 200, quyền chủ danh sách, validation trước xóa và rollback nếu lỗi.

Trước, lưu thông tin truyện tải toàn bộ JSON của tất cả truyện để kiểm tra genres. Sau:

```ts
  const allowedGenres=new Set(standardGenres);
  if(input.fields.genres.some(g=>!allowedGenres.has(g))){
   const genreRows=await db.prepare("SELECT json_quote(json_extract(data,'$.genres')) AS genres FROM novels").all<{genres:string}>();
   const storedGenres=genreRows.results.flatMap(row=>JSON.parse(row.genres)||[]);
   for(const genre of storedGenres)allowedGenres.add(genre);
  }
```

Nhánh thể loại chuẩn bỏ hẳn truy vấn catalog; thể loại cũ chỉ lấy genres. json_quote giữ hành vi với dữ liệu cũ dạng chuỗi, null hoặc thiếu trường.

Dashboard và storage summary gom SELECT vào batch. Lưu chương đưa SELECT kết quả vào cuối batch ghi, sau audit, để giữ thứ tự changes() và snapshot cùng transaction.

| Luồng | SQL trước → sau | Lượt D1 trước → sau |
| --- | --- | --- |
| Thay 200 truyện trong danh sách | 402 → 4 | Giữ 3 |
| Lưu cấu hình 200 ID, gồm ghi/audit | 202 → 3 | Giữ 2 |
| Lưu metadata thể loại chuẩn, tính auth | 5 → 4 | 4 → 3 |
| Dashboard, tính auth | Giữ 8 | 8 → 4 |
| Lưu chương, chưa tính auth caller | Giữ 7 | 5 → 4 |
| Đọc danh sách, chưa tính auth caller | Giữ 2 | 2 → 1 |

Không đánh đồng số câu SQL với số lượt gọi batch. Chi tiết, code và test regression: [review-database-input-2026-11-20.md](review-database-input-2026-11-20.md).

## 8. Kiểm chứng và review của lần cập nhật GitHub

Đã chạy lại trên checkout source Site đúng 09115f8; runtime/tests/config ở nhánh GitHub mới trùng byte với mốc này. Lượt GitHub chỉ thêm README/note và ẩn email trong ghi chú lịch sử, không thay behavior.

Lệnh thực chạy:

```powershell
# GITLEAKS_BIN trỏ Gitleaks 8.30.1 đã cài trong môi trường kiểm thử
npm run check
```

**Kết quả: exit 0.**

- TypeScript: đạt.
- ESLint: đạt, không warning.
- Vitest coverage: 22 tệp, **226 test đạt**.
- Coverage: statements 90,59%; branches 84,17%; functions 94,37%; lines 95,20%.
- Gitleaks working tree và lịch sử: không phát hiện secrets.
- Build Vinext/Vite: đạt.
- git diff --check: đạt.

Test trước đó đã smoke form admin, lưu nháp chương, lưu cấu hình, theo dõi và danh sách trên Worker local .qa/state. Lượt GitHub không lặp E2E hay ghi lên production; các kết quả smoke trước đó nằm trong báo cáo tính năng.

Có agent khác kiểm tra độc lập tính toàn vẹn source/các tệp bị loại và những điểm cần nói rõ trong note; root review diff upload cuối. Đây không phải một cuộc audit correctness mới cho toàn bộ 243 tệp chênh lệch giữa hai dự án. Báo cáo từng chức năng được đưa lên cùng source để người đọc xem chi tiết.

Snapshot Site không có .github/workflows/quality.yml của nhánh Site cũ. Workflow cũ vẫn ở nhánh cũ; nhánh mới chưa có GitHub Actions CI. Không tuyên bố kiểm thử local là một lần CI chạy trên GitHub.

## 9. Dữ liệu, bí mật và giới hạn

- Không có database dump, thư mục .qa, node_modules, dist, coverage, outputs, runtime state, file .env thật hay API key trong tree upload.
- .env.example chỉ là tên biến/giá trị mẫu; bí mật production được cấu hình riêng trên server.
- Bìa mẫu, font, ảnh fixture và MP3 im lặng trong tests/fixtures là asset source/fixture đã có chủ đích; không phải bản sao media của người dùng.
- Ghi chú GHIEN_AUDIO_LICH_SU_GIAO_DIEN.md có email vận hành đã tồn tại trên nhánh GitHub cũ. Tip mới ẩn email này; không rewrite/purge lịch sử cũ nên không tuyên bố mọi commit lịch sử đều không có thông tin cá nhân.
- Cần cấu hình dịch/mail/TTS riêng khi chạy ở môi trường khác. Test dùng mock cho dịch vụ ngoài; không xác nhận quota, giá hay kết quả live của các provider.
- Không chạy migration hoặc thay audience/deployment Site trong lượt GitHub update.
- main và codex/site-ui giữ nguyên; nhánh chứa Site hiện tại là codex/ghien-audio-current. Không tạo PR giữa các lịch sử không chung tổ tiên, không force-push.
- File note này nằm trong cùng commit GitHub của lần cập nhật. SHA/URL thành công được xác nhận riêng sau push để tránh tự ghi SHA của commit chứa chính note.

