# Báo cáo tối ưu code bằng Ponytail — 19/11/2026

## 1. Kết quả và phạm vi

Yêu cầu: dùng Ponytail để làm code Ghiền Audio đơn giản hơn, giữ chức năng hiện tại.

Đã sửa 11 tệp nguồn: thêm 27 dòng, xóa 44 dòng, giảm ròng 17 dòng. Báo cáo không tính vào số dòng nguồn này. Thay đổi tập trung vào bốn điểm: nhánh giao diện không thể chạy, tùy chọn polling không dùng, kiểu dữ liệu khai báo trùng và câu SQL xếp hạng bị chép hai lần.

Đây là giảm độ phức tạp khi bảo trì. Không có phép đo tốc độ tải trước/sau, nên không khẳng định trang tải nhanh hơn hoặc đạt dưới 1 giây.

Nguồn đã đồng bộ từ đúng Site `appgprj_6ad9b1fa20a8819194dda408d0643cf7`, base commit `7fd96f5ff828b692944bbe5be423f30d7bb80e94`. Làm trong checkout riêng `ghien-audio-ponytail-20261119`, giữ nguyên checkout cũ và thay đổi chưa commit trong bản làm việc trước.

## 2. Các tệp đã sửa

| Tệp | Công dụng thay đổi |
| --- | --- |
| `shared/hooks/use-resource.ts` | Bỏ tùy chọn polling chưa dùng; giữ tải dữ liệu, cache, reload và abort |
| `features/catalog/components/home.tsx` | Chuyển initialData thành tham số thứ hai |
| `features/catalog/components/search.tsx` | Cập nhật lời gọi hook cho tìm kiếm |
| `features/catalog/components/all-novels.tsx` | Cập nhật hook và dùng CatalogPage đã có |
| `features/catalog/components/story-ranking.tsx` | Cập nhật hook và dùng RankingData đã có |
| `features/novels/components/novel-detail.tsx` | Cập nhật hook trang chi tiết |
| `features/library/components/collection.tsx` | Chỉ giữ FollowingView và nội dung theo dõi thực sự được dùng |
| `app/following/page.tsx` | Render FollowingView trực tiếp |
| `app/library/page.tsx` | Render LibraryView trực tiếp |
| `features/catalog/server/read-model.ts` | Giữ một bản SQL xếp hạng dùng chung |
| `features/catalog/server/routes.ts` | Dùng lại statement xếp hạng |

## 3. Bỏ polling chưa dùng

Trước — `shared/hooks/use-resource.ts`:

```ts
export function useResource<T>(path: string, pollMs = 0, options?: ResourceOptions<T>) {
```

```ts
  useEffect(() => {
    if (!pollMs) return;
    const interval = window.setInterval(reload, pollMs);
    return () => window.clearInterval(interval);
  }, [pollMs, reload]);
```

Sau:

```ts
export function useResource<T>(path: string, options?: ResourceOptions<T>) {
```

Effect trên đã được xóa. Đã rà mọi caller: không chỗ nào truyền chu kỳ khác 0. Vì vậy timer này chưa từng chạy trong luồng hiện tại.

Ví dụ trước — `features/novels/components/novel-detail.tsx`:

```ts
  const { data, loading, error } = useResource<NovelDetail>(`/api/novels/${novelId}`, 0, { initialData });
```

Sau:

```ts
  const { data, loading, error } = useResource<NovelDetail>(`/api/novels/${novelId}`, { initialData });
```

Luồng giữ nguyên: nhận dữ liệu SSR/cache → hiển thị → tải API nếu cần → cập nhật trạng thái; khi người dùng thao tác thì reload vẫn xóa cache cần thiết và tải lại. AbortController và chặn response cũ không bị sửa.

Nếu sau này một màn hình thật sự cần polling thì thêm theo yêu cầu cụ thể của màn hình đó. Không giữ tùy chọn chỉ để dự phòng.

## 4. Bỏ nhánh thư viện không thể chạy

Trước — `features/library/components/collection.tsx`:

```tsx
export function CollectionView({ kind }: { kind: 'library' | 'following' }) {
  return kind === 'library' ? <LibraryView /> : <LegacyCollectionView kind={kind} />;
}
function LegacyCollectionView({ kind }: { kind: 'library' | 'following' }) {
```

Trong component cũ còn có:

```ts
  const novels = (kind === 'library' ? data?.favorites : data?.following) || [];
```

Nhánh library đã được chuyển sang LibraryView trước khi vào LegacyCollectionView. Vì vậy các điều kiện library bên trong LegacyCollectionView không thể xảy ra.

Sau:

```tsx
export function FollowingView() {
  const { data, loading, error, reload } = useResource<{ following: Novel[] }>(
    '/api/library',
  );
```

```ts
  const novels = data?.following || [];
```

Hai trang gọi component tương ứng trực tiếp:

```tsx
// app/library/page.tsx
export default function LibraryPage() {
  return <LibraryView />;
}
```

```tsx
// app/following/page.tsx
export default function FollowingPage() {
  return <FollowingView />;
}
```

Luồng: mở /following → tải /api/library → đọc following → hiển thị thẻ truyện. Khi nhận sự kiện ghien-library-updated, hook reload vẫn chạy; bỏ theo dõi trong màn hình làm truyện biến mất ngay. /library vẫn dùng cùng LibraryView trước đây.

Không đổi URL, nội dung hiện hành, API, cookie hay khóa localStorage. Chỉ bỏ wrapper, prop kind và phần giao diện thư viện không thể chạy.

## 5. Dùng kiểu dữ liệu đã có

Trước — `features/catalog/components/all-novels.tsx` khai báo lại:

```ts
type CatalogPage = { novels:Novel[]; page:number; pages:number; total:number; pageSize:number; offset:number };
```

Sau:

```ts
import type { CatalogPage } from '../types';
```

Trong `story-ranking.tsx`, thay generic tự khai báo bằng kiểu RankingData hiện có:

```ts
 const {data,loading,error,reload}=useResource<RankingData>('/api/rankings?period='+period, { initialData: period === 'month' ? initialData : undefined });
```

Nhờ vậy UI và dữ liệu server cùng dùng một định nghĩa. Bỏ các import Novel không còn dùng. Đây là thay đổi TypeScript, không sửa JSON trả về hay cách hiển thị.

## 6. Giữ một câu SQL xếp hạng

Trước, `features/catalog/server/routes.ts` và `read-model.ts` đều chứa nguyên câu SQL đếm người nghe. Sửa một nơi có thể bỏ sót nơi còn lại.

Sau — thêm trong `read-model.ts`:

```ts
export function rankingStatement(db: D1Database, since: string) {
  return db.prepare("SELECT n.data,COUNT(DISTINCT p.listener) AS listeners FROM novels n LEFT JOIN chapters c ON c.novel_id=n.id AND json_extract(c.data,'$.status')='PUBLISHED' LEFT JOIN listening_completions p ON p.chapter_id=c.id AND p.completed_at>=? WHERE n.visible=1 GROUP BY n.id ORDER BY listeners DESC,json_extract(n.data,'$.updatedAt') DESC,n.id ASC LIMIT 7").bind(since);
}
```

API tiếp tục thực thi bằng all():

```ts
  const rows=await rankingStatement(db,since).all<{data:string;listeners:number}>();
```

Trang chủ tiếp tục đưa statement vào đúng vị trí trong db.batch():

```ts
    rankingStatement(db, since),
```

Luồng API: chọn ngày/tuần/tháng → tính since như cũ → tạo statement → all() → serialize JSON. Luồng trang chủ: tạo statement tháng → chạy cùng các statement khác trong một db.batch() → render dữ liệu SSR.

Nội dung SQL, bind tham số, COUNT(DISTINCT), lọc truyện công khai/chương đã phát hành, thứ tự và LIMIT 7 đều giữ nguyên. Không tạo repository/service/lớp truy vấn mới. Số lần truy vấn database không giảm; lợi ích là chỉ còn một nơi quản lý SQL.

## 7. Review

Một agent khác, không phải người sửa frontend, đã review độc lập diff cuối của cả 11 tệp. Kết quả: không còn phát hiện cần sửa trong phạm vi diff.

Review đã đối chiếu mọi caller của useResource, component thực sự được render, sự kiện reload thư viện, kiểu dữ liệu trả về và hai bản SQL cũ. Root cũng kiểm tra diff cuối và git diff --check.

Không mở rộng sang viết lại carousel, player, xác thực hay các dịch vụ AI: chưa có lý do cụ thể cho việc thay đổi các phần đó trong lượt này. Không thêm cơ chế, state hoặc dependency để dự phòng.

Chỉnh định dạng nhỏ đi kèm: thêm newline cuối all-novels.tsx. Không xem việc này là tối ưu chức năng.

## 8. Kiểm thử thực tế

| Kiểm tra | Kết quả |
| --- | --- |
| `npm run typecheck` | Exit 0 |
| `npm run lint` | Exit 0, không có warning |
| `npm test` | 21 tệp, 216 test đạt trước bước gom SQL |
| `npm run test:coverage` trong `npm run check` | 21 tệp, 216 test đạt sau bước gom SQL |
| Coverage | Statements 90,52%; branches 83,82%; functions 94,44%; lines 95,18% |
| `npm run security:secrets` với GITLEAKS_BIN trỏ Gitleaks 8.30.1 | Exit 0; working tree và lịch sử không phát hiện secrets |
| `node <Sites-plugin>/scripts/build-site.mjs` trên source cuối | Exit 0, build thành công |
| `git diff --check` | Exit 0 |

Lần chạy npm run check ban đầu dừng ở security:secrets vì chưa có Gitleaks trong PATH, không phải do test thất bại. Sau đó đã tải Gitleaks 8.30.1 từ bản phát hành chính thức, xác minh SHA-256 và chạy lại riêng bước scan thành công. Build cuối cũng đã chạy riêng thành công. Không tuyên bố nguyên lệnh npm run check đã kết thúc thành công trong lần chạy đầu.

Preview QA ban đầu bị hạn chế kết nối trong sandbox. Chạy lại công cụ local bằng quyền thực thi phù hợp đã khởi tạo 78 câu lệnh database và MP3 mẫu thành công. Database QA chỉ ở .qa/state với ID placeholder; không ghi vào database công khai. Một lần build khi preview đang mở gặp EPERM; đã dừng preview và build lại thành công.

Kiểm tra trực tiếp bằng trình duyệt trên localhost:3011:

- Trang chủ hiển thị danh mục SSR, Tất cả truyện và bảng xếp hạng.
- Đổi Top Tháng sang Top Tuần nhận dữ liệu và trạng thái chọn đúng.
- Trang tài khoản đăng nhập bằng tài khoản fixture QA thành công.
- Trang theo dõi khi rỗng hiển thị đúng empty state.
- Theo dõi truyện từ tìm kiếm: số tim đổi thành 1 và truyện xuất hiện ở /following.
- Bỏ theo dõi ngay trong /following: danh sách tự cập nhật về trạng thái rỗng.
- Trang chi tiết hiển thị dữ liệu; Lưu truyện đổi thành Đã lưu truyện.
- Mở /library → Tất cả truyện: hiển thị đúng một truyện đã lưu.

Đây là smoke test trực tiếp, không phải chạy toàn bộ bộ Playwright E2E. Không kiểm thử lại mọi chức năng quản trị, AI hoặc mọi kích thước màn hình.

Ảnh QA: `../ponytail-qa-library-20261119.jpg` nằm ở thư mục workspace cha, không đưa vào source repository.

## 9. Database, thư viện, môi trường và triển khai

Không thêm bảng, migration, biến môi trường production, dependency runtime hay dịch vụ bên ngoài. Không sửa dữ liệu người dùng hoặc dữ liệu public. Không xóa dữ liệu truyện mẫu hiện có.

Node_modules được dùng lại từ bản làm việc có package-lock cùng SHA-256; không thay package.json/package-lock.json. Gitleaks chỉ nằm trong thư mục tools của workspace cha, phục vụ kiểm thử, không phải dependency của web.

Báo cáo này được đóng gói cùng source để cập nhật qua repository Sites nội bộ. Khi ghi báo cáo, source chưa push và bản online vẫn là version 14. Kết quả commit/version/deployment chỉ xác nhận sau khi công cụ phát hành trả về thành công và sẽ được ghi trong phiếu triển khai cạnh báo cáo tại workspace. GitHub không được push trong lượt này; vẫn theo lịch Chủ nhật 21:00 hoặc yêu cầu riêng của chủ dự án.

**Chặn phát hành:** bộ duyệt tự động đã từ chối lệnh đóng gói/push qua Site workflow trước khi tiến trình được khởi chạy. Lý do: yêu cầu hiện tại cho phép tối ưu và kiểm thử, chưa có cho phép cụ thể để đưa thay đổi lên web công khai. Không thử đi vòng qua chặn. Bản tối ưu chỉ giữ local, chưa push repository nội bộ, chưa tạo version hoặc deployment mới. Chờ chủ dự án cho phép xuất bản; version 14 vẫn là bản công khai hiện tại.

**Cập nhật cho phép xuất bản:** sau bước trên, chủ dự án đã trả lời “Xuất bản bản tối ưu”. Đã mở lại checkout bằng công cụ Sites và xác minh source vẫn đúng commit local đã kiểm thử 921c168b76b3024af34c8f1841a3d82967715c80; source nội bộ chưa phát sinh thay đổi mới. Lần tiếp tục này chỉ bổ sung ghi chú cho phép và phát hành đúng runtime đã review. Kết quả version/deployment sẽ được lưu trong phiếu `reports/ponytail-publication-2026-11-19.md` tại workspace cha sau khi Sites xác nhận. GitHub vẫn không cập nhật.

Không đưa .qa, outputs, coverage, node_modules, dist, token hoặc secrets vào commit.

