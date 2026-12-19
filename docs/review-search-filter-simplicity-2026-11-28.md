# Báo cáo code: đơn giản hóa tìm kiếm và bộ lọc

Ngày: 28/11/2026, giờ Việt Nam. Áp dụng Ponytail theo yêu cầu chủ web.

## 1. Yêu cầu và cách xử lý

Các ô tìm kiếm/lọc cần dễ hiểu, dùng quy tắc nhất quán và không có thêm lớp xử lý không cần thiết. Giữ luồng bộ lọc: sửa lựa chọn trong form → bấm Lọc → URL ghi điều kiện đã áp dụng → hiển thị kết quả. Chọn nhiều thể loại lấy truyện có đủ các thể loại; nhiều trạng thái lấy một trong các trạng thái đã chọn. Tên truyện khớp chính xác vẫn được ưu tiên.

Sửa các lỗi cụ thể: gợi ý header bỏ sót tác giả; khoảng trắng và dấu tiếng Việt xử lý khác nhau giữa các ô; từ khóa hai tab quản trị ảnh hưởng nhau; link thể loại lại tìm như từ khóa; Enter bị nuốt khi danh sách gợi ý đóng. Không thiết kế lại form hoặc tạo hệ thống tìm kiếm mới.

## 2. Gợi ý header: bỏ lần lọc sai và trùng

Tệp `features/catalog/components/search-suggestions.tsx`.

Trước:

```ts
novels: data.novels.filter(n => normalize(n.title).includes(normalize(query))).slice(0, 6)
```

Sau:

```ts
novels: data.novels.slice(0, 6)
```

`/api/catalog?q=...` đã gọi `readCatalog` → `searchCatalog` → `filterCatalog`. API trả danh sách đã lọc và xếp hạng tên truyện/tên khác/tác giả/thể loại/thẻ. Lọc lại chỉ theo tên tại browser loại mất kết quả khớp tác giả. Bỏ hàm normalize riêng tại component, dùng nguyên thứ tự API; vẫn giới hạn sáu gợi ý. Giữ debounce 180 ms, AbortController và kiểm tra query để tránh response cũ thay kết quả mới. Lỗi gợi ý vẫn cho phép mở trang tìm tất cả.

Input giới hạn 300 ký tự. Giữ `cmdk` đã có để điều khiển bàn phím, không tự viết một combobox mới.

Kiểm tra thật version 24 phát hiện nhập ngay sau reload có thể mất nội dung trước khi giao diện khởi tạo xong. Sau khi trang sẵn sàng, cùng thao tác tìm tác giả trả đúng kết quả. Thêm guard mount tại chính component:

```ts
const [ready, setReady] = useState(false);
useEffect(() => { setReady(true); }, []);
// CommandInput: disabled={!ready}
```

Input chưa nhận thao tác khi handler chưa sẵn sàng; sau mount mở nhập bình thường. Đây là một boolean cho lỗi đã quan sát, không phải hook/trình quản lý trạng thái mới. Không tuyên bố rút ngắn thời gian tải trang. Guard chỉ áp dụng header search; không thay luồng khởi tạo toàn ứng dụng.

## 3. Enter và URL tìm kiếm

Tệp `components/shell.tsx`.

Trước:

```ts
router.push(`/search?q=${encodeURIComponent(query)}`);
```

Sau:

```ts
const params = catalogFilterParams({ ...emptyFilters, query });
router.push('/search' + (params.size ? '?' + params : ''));
```

Header dùng cùng hàm URL của bộ lọc. Hàm `catalogFilterParams` trim và giới hạn từ khóa 300 ký tự; chuỗi toàn khoảng trắng mở `/search`, không tạo điều kiện rỗng. Dùng URLSearchParams có sẵn để encode, không viết thêm bộ dựng URL.

Review độc lập phát hiện `cmdk` chặn Enter kể cả không có option đang mở. Bổ sung ngay tại handler hiện có trong `search-suggestions.tsx`:

```ts
if (event.nativeEvent.isComposing || event.keyCode === 229) return;
if (event.key === 'Escape') { event.preventDefault(); setFocused(false); }
if (event.key === 'Enter' && !open) {
  event.preventDefault();
  event.currentTarget.closest('form')?.requestSubmit();
}
```

Popup đóng thì Enter gửi form theo nền tảng. Popup mở thì giữ cách chọn gợi ý của cmdk. Guard IME giữ việc xác nhận chữ đang gõ không vô tình gửi form. Không thêm state, keyboard manager hoặc đường gọi router thứ hai cho Enter.

## 4. Bộ lọc: giữ một draft, làm rõ nút xóa

Tệp `features/catalog/components/catalog-filter-form.tsx`.

Trước: nút `Đặt lại` chỉ xóa draft nhưng tên dễ khiến người dùng hiểu là đã bỏ điều kiện của kết quả.

Sau:

```tsx
<button type="button" className="button button-secondary"
  onClick={() => setDraft(emptyFilters)}>Xóa lựa chọn</button>
```

Nút xóa lựa chọn trong form; người dùng bấm Lọc để áp dụng. Không đổi kết quả hoặc URL khi đang chọn. Trang chủ, trang tìm kiếm và hộp lọc mobile tiếp tục dùng chung component. Đóng hộp mobile bỏ draft chưa áp dụng; mở lại lấy điều kiện từ URL. Giữ nhóm thể loại và ba trạng thái hiện có.

## 5. Quy tắc tìm kiếm dùng lại

Tệp `features/catalog/domain/catalog-filters.ts`.

```ts
export function normalizeSearch(value: string): string {
  return value.trim().toLocaleLowerCase('vi').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ');
}
```

Không dấu, khác hoa/thường, khoảng trắng đầu/cuối và nhiều khoảng trắng liên tiếp dùng cùng quy tắc. Chuẩn hóa từ khóa một lần trước vòng lặp:

```ts
const term = normalizeSearch(filters.query);
return novels.map(novel => ({ novel, score: titleMatchScore(novel, term) }))
```

Trước đó `titleMatchScore` chuẩn hóa lại cùng từ khóa ở mỗi truyện. Hàm tính điểm nay là nội bộ vì không có caller bên ngoài. Không đổi thứ tự điểm, lọc thể loại/trạng thái hoặc thứ tự sắp xếp. Các điều kiện được xuống dòng và đặt tên rõ hơn; phần này là cải thiện khả năng đọc, không tuyên bố tăng tốc theo số đo.

`parseCatalogFilters` tiếp tục đọc URL, bỏ trạng thái/sort không hợp lệ và hỗ trợ URL cũ `UPDATING` bằng `ONGOING`. Không bỏ validation để rút ngắn code.

## 6. Các ô quản trị và link thể loại

Tệp `features/admin/components/admin.tsx`:

Trước: `query` và `matches` dùng chung, điều kiện hiển thị phụ thuộc `tab`.

Sau:

```ts
const homeTerm = normalizeSearch(homeQuery), novelTerm = normalizeSearch(novelQuery);
const homeMatches = data.novels.filter(n =>
  normalizeSearch(n.title + ' ' + n.author).includes(homeTerm));
const novelMatches = data.novels.filter(n =>
  normalizeSearch(n.title + ' ' + n.author).includes(novelTerm) &&
  (filter === 'all' || n.visible === (filter === 'visible')));
```

Hai ô độc lập giữ hai từ khóa riêng. Đây là thêm đúng một state để bỏ sự phụ thuộc không mong muốn giữa hai tab; không xây store hoặc hook tổng quát. Thay tab không làm từ khóa tab trước lọt sang tab sau. Bộ lọc đang ẩn/đang hiển thị chỉ áp dụng ở quản lý truyện.

`features/admin/components/admin-novel-editor.tsx`: bỏ normalize riêng của thể loại; tìm thể loại/chương dùng `normalizeSearch`, chuẩn hóa query ngoài vòng lặp. Input dùng `type="search"`, maxLength 300. Không thay nội dung đang sửa hoặc action lưu/xuất bản.

`features/novels/components/novel-detail.tsx`: link thể loại chuyển từ `/search?q=...` sang `/search?genre=...`, nên lọc đúng thể loại. Link từ khóa giữ `q` vì đó là tìm từ khóa.

`features/library/components/reading-lists.tsx` và `features/novels/domain/chapter-groups.ts`: bỏ hai normalize riêng, gọi lại `normalizeSearch`. Thư viện và tìm chương công khai nay xử lý nhiều khoảng trắng liên tiếp giống các ô khác. Input tìm trong thư viện và tìm chương có giới hạn 300 ký tự. Giữ quy tắc tìm xuyên tất cả nhóm chương khi có từ khóa; xóa từ khóa quay lại nhóm đã chọn. Không đổi lựa chọn truyện trong danh sách hoặc nhóm chương 100 mục.

Ví dụ thực tế sau sửa: `  duong   den  ` tìm được **Đường đến bình minh**; `  im   lang  ` tìm được **MP3 im lặng**; `  tien   hiep  ` tìm được thể loại **Tiên hiệp**. Các ví dụ này dùng dữ liệu QA, không tạo truyện mới trên web.

## 7. Review, phạm vi và kiểm thử

Root đọc diff agent phụ trách quản trị; agent khác review độc lập phần catalog/header và phần quản trị. Hai phát hiện cần sửa về Enter và guard IME đã được xử lý. Không còn phát hiện cần chặn phát hành sau các sửa này.

Không thêm dependency, bảng, migration, cache, API hoặc backend tìm kiếm. Không gọi AI/TTS, gửi email, đổi secret, quyền người dùng hoặc dữ liệu production. Form nhập nội dung và logic lưu/xóa không thuộc thay đổi này.

Các kiểm tra và kết quả cuối được ghi trước khi đóng gói source. E2E chỉ chạy tại `http://127.0.0.1:3011`, trạng thái `.qa/state` riêng; chặn request ra ngoài. Không đưa QA state, screenshot, browser, node_modules hoặc build vào Git.

| Lệnh/kiểm tra | Kết quả bản cuối |
|---|---|
| `npm test -- --reporter=dot` | PASS, 23 tệp, 271 tests |
| `npm run typecheck` | PASS |
| `node <Sites plugin>/scripts/build-site.mjs` | PASS |
| E2E theo lệnh bên dưới, trước guard mount | 14 PASS, 4 SKIP, 0 FAIL; 38,9 giây |
| `npm run test:e2e -- tests/e2e/search-suggestions.spec.ts --project desktop`, sau guard mount | 2 PASS, 0 FAIL; 7,4 giây; đã chạy lại typecheck/build |
| `npm run security:secrets` với Gitleaks 8.30.1 có sẵn, sau guard mount | PASS working tree và lịch sử 126 commits, không phát hiện secret |
| `git diff --check` | PASS |

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = '<workspace>\tools\playwright'
npm run test:e2e -- tests/e2e/catalog-filters.spec.ts tests/e2e/home-filter.spec.ts tests/e2e/filter-genres.spec.ts tests/e2e/admin-search-simple.spec.ts tests/e2e/search-suggestions.spec.ts tests/e2e/full-coverage.spec.ts --grep 'E-FILTER|E-HOME-FILTER|E-GENRES|E-ADMIN-SEARCH|E-GENRE-LINK|E-SEARCH-INPUT|E-SEARCH-ERROR|E-LIBRARY:'
```

4 SKIP là header search bị ẩn trên mobile (2), bộ lọc dock chỉ có mobile (1), kiểm tra home filter dành desktop (1). Không bỏ qua case thất bại. Lần khởi động E2E đầu tiên không tìm thấy browser ở cache mặc định; đã trỏ biến môi trường về Chromium QA có sẵn rồi chạy lại, không cài browser/dependency mới.

Test kiểm tra kết quả tác giả và ưu tiên tên chính xác; gợi ý lỗi vẫn tìm được; Enter với query trắng/sau Escape, guard IME 229; bộ lọc chưa submit không thay kết quả; xóa lựa chọn chưa áp dụng; URL và lịch sử; draft mobile; hai tab admin độc lập; hiển thị/ẩn; tìm thể loại và chương không dấu/khoảng trắng; link thể loại; lọc và lưu danh sách thư viện.

Root đã đọc diff cuối. Review độc lập bổ sung xác nhận không có import cycle khi dùng lại normalizeSearch, không đổi tập truyện đã chọn trong thư viện, range/thứ tự chương hoặc validation URL. Giới hạn: chưa benchmark catalog rất lớn, không kiểm thử lại tính năng ngoài phạm vi tìm kiếm/lọc. Không đưa ra số cải thiện tốc độ chưa đo.

Guard mount được review độc lập: SSR và render client đầu cùng disabled, sau commit mới bật nên không tạo hydration mismatch; không thêm timer hoặc retry. Nếu JavaScript không tải được, ô header vẫn disabled; tính năng gợi ý vốn phụ thuộc JavaScript. Không xử lý thời gian khởi tạo toàn app trong thay đổi này.

## 8. Source và triển khai

Base nội bộ: `d7bfb62f41bd9057645bf424d87c94bc9b26a715`, Site version 23. Site: `appgprj_6ad9b1fa20a8819194dda408d0643cf7`.

Đóng gói/xuất bản qua kho nội bộ Sites; GitHub chỉ cập nhật theo lịch hoặc khi chủ web yêu cầu. Kết quả publish và xác minh browser được bổ sung sau khi công cụ trả trạng thái thật. Các báo cáo local khác trong checkout active được giữ nguyên.
