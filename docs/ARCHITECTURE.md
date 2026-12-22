# Bản đồ mã nguồn Ghiền Audio

Ghiền Audio dùng **TypeScript** cho cả frontend và backend. Dự án được tổ chức theo tính năng trong `features/` và triển khai cùng nhau trên Cloudflare Workers.

## Công nghệ

| Phần | Ngôn ngữ và công nghệ | Tệp để kiểm tra |
| --- | --- | --- |
| Frontend | TypeScript và TSX với React. TSX dùng cú pháp JSX để viết giao diện. CSS quy định bố cục, màu và chữ. | [Layout](../app/layout.tsx), [CSS chính](../app/globals.css), [dependencies](../package.json) |
| Routing và build | Vinext trên Vite, theo cấu trúc Next.js App Router. `app/**/page.tsx` khai báo các trang. Một số trang đọc dữ liệu trên server rồi truyền vào component React. | [Cấu hình Vite](../vite.config.ts), [trang chủ](../app/page.tsx) |
| Backend | TypeScript chạy trên Cloudflare Workers. API xử lý quyền, nghiệp vụ và truy vấn SQL. Zod kiểm tra dữ liệu đầu vào ở các endpoint. | [Điều phối API](../server/api.ts), [manifest hosting](../.openai/hosting.json) |
| Database và tệp | Cloudflare D1 dùng SQL theo cú pháp SQLite. Drizzle định nghĩa schema. R2 lưu ảnh và audio đã đăng. | [Schema](../db/schema.ts), [migration SQL](../drizzle/), [kết nối D1/R2](../db/storage.ts) |
| Dữ liệu trong trình duyệt | `localStorage` giữ lịch sử nghe và các cài đặt phát. IndexedDB giữ bản nháp dịch và tạo audio. | [Trình phát](../features/listening/components/player-context.tsx), [bản nháp cục bộ](../features/production/client/local-draft.ts) |

## Cấu trúc

```text
app/                         URL trang, layout, globals.css, API entrypoint
features/
  accounts/                  Đăng nhập, hồ sơ, nhãn thành viên, quên mật khẩu
  catalog/                   Trang chủ, tìm kiếm, mới cập nhật, xếp hạng
  novels/                    Chi tiết, bìa/thẻ truyện, kiểu Novel/Chapter, media
  listening/                 Trình phát, lịch sử nghe, đồng bộ tiến độ và lượt nghe
  chapter-reports/           Báo lỗi chương, giới hạn 3 bản ghi/chương và hộp thư admin
  comments/                  Bình luận, trả lời và kiểm tra quyền thao tác
  library/                   Theo dõi, lưu truyện, bộ sưu tập
  admin/                     Quản trị truyện/chương, mẫu trình bày
  production/                Dịch/tạo giọng AI độc lập, lưu trên trình duyệt, tải MP3 về
  publishing/                Đồng bộ có token từ hệ thống dịch/lồng tiếng local
components/                  Shell, điều hướng, icon, trạng thái tải/lỗi
  ui/                        Các primitive giao diện dùng chung
shared/
  api/client.ts              Hàm fetch JSON phía trình duyệt
  hooks/use-resource.ts      Hook tải và làm mới dữ liệu
  format.ts                  Định dạng ngày, thời lượng
server/                      Điều phối API, HTTP context/lỗi/body, health
db/                          Binding D1/R2, schema, chuyển đổi dữ liệu
drizzle/                     SQL migrations đã phát hành, giữ nguyên đường dẫn
lib/                         Hạ tầng connector của Sites và tiện ích CSS
tests/                       Unit, integration, API, browser E2E
scripts/                     Công cụ chạy, build, kiểm tra, triển khai
```

Trong mỗi tính năng, chỉ tạo thư mục khi có code: `components/` cho React, `client/` cho localStorage/đồng bộ trình duyệt, `domain/` cho quy tắc thuần dùng ở cả hai phía, `server/` cho API và SQL, `types.ts` cho dữ liệu trao đổi. Không tạo sẵn một lớp service/repository trống cho mọi chức năng.

## Tìm đúng chỗ để sửa

Mở thư mục `ghien-audio-fresh-20261022` trong VS Code. Dùng **Ctrl+P** rồi dán đường dẫn trong bảng hoặc bấm liên kết từ tài liệu Markdown. Cột frontend chỉ đến giao diện và thao tác trong trình duyệt. Cột backend chỉ đến API, phân quyền hoặc truy vấn dữ liệu.

### Tính năng người nghe

| Chức năng | Frontend | Backend |
| --- | --- | --- |
| Giao diện chung, menu, chân trang | [Layout](../app/layout.tsx), [shell](../components/shell.tsx), [menu mobile](../components/mobile-navigation.tsx), [chân trang](../components/site-footer.tsx), [CSS](../app/globals.css) | [Cài đặt liên hệ](../features/contact/server/contact-settings.ts) |
| Trang chủ, banner, truyện mới và tất cả truyện | [Trang chủ](../app/page.tsx), [giao diện trang chủ](../features/catalog/components/home.tsx), [banner](../features/catalog/components/home-spotlight.tsx), [truyện mới](../features/catalog/components/recent-carousel.tsx), [tất cả truyện](../features/catalog/components/all-novels.tsx) | [Đọc danh mục](../features/catalog/server/read-model.ts), [API danh mục](../features/catalog/server/routes.ts) |
| Tìm kiếm, chọn thể loại, lọc truyện | [Trang tìm kiếm](../app/search/page.tsx), [kết quả](../features/catalog/components/search.tsx), [form lọc](../features/catalog/components/catalog-filter-form.tsx), [menu thể loại](../features/catalog/components/header-genres.tsx) | [API danh mục](../features/catalog/server/routes.ts). [Quy tắc lọc](../features/catalog/domain/catalog-filters.ts) được dùng chung. |
| Bảng xếp hạng | [Giao diện xếp hạng](../features/catalog/components/story-ranking.tsx) | [Truy vấn xếp hạng](../features/catalog/server/read-model.ts), [API xếp hạng](../features/catalog/server/routes.ts) |
| Chi tiết truyện, bìa và danh sách chương | [Chi tiết truyện](../features/novels/components/novel-detail.tsx), [thẻ truyện](../features/novels/components/novel-card.tsx), [bìa](../features/novels/components/cover.tsx) | [Đọc chi tiết và danh sách chương](../features/novels/server/read-model.ts), [phục vụ ảnh và audio](../features/novels/server/media.ts) |
| Phát audio, giọng đọc, tốc độ, hẹn giờ | [Nút điều khiển](../features/listening/components/player.tsx), [trạng thái phát](../features/listening/components/player-context.tsx) | [Audio được xuất bản](../features/novels/server/media.ts) |
| Lịch sử nghe, nghe tiếp, xóa mục | [Trang lịch sử](../app/history/page.tsx), [danh sách](../features/listening/components/history.tsx), [nút Tiếp tục nghe](../features/listening/components/listening.tsx), [lưu tiến độ](../features/listening/components/player-context.tsx) | [API chi tiết truyện và chương](../features/novels/server/routes.ts) cấp lại thông tin chương và audio khi nghe tiếp. [Đồng bộ trên trình duyệt](../features/listening/client/progress-sync.ts), [API và D1](../features/listening/server/progress.ts) lưu tiến độ của tài khoản. |
| Tính lượt nghe và chống cộng trùng | [Đo thời lượng và khôi phục lần nghe](../features/listening/components/player-context.tsx), [hàng đợi gửi lượt](../features/listening/client/completion-sync.ts) | [API lượt nghe](../features/listening/server/routes.ts), [ghi lượt và tính lại tổng](../features/listening/server/listening-completions.ts), [khóa duy nhất](../drizzle/0018_listening_playbacks.sql) |
| Đăng ký, đăng nhập, đăng xuất, hồ sơ, quên mật khẩu | [Tài khoản](../features/accounts/components/account.tsx), [menu tài khoản](../features/accounts/components/account-menu.tsx), [hồ sơ](../features/accounts/components/profile.tsx), [khôi phục mật khẩu](../features/accounts/components/password-recovery.tsx) | [Phiên đăng nhập](../features/accounts/server/auth.ts), [hồ sơ](../features/accounts/server/profile.ts), [đặt lại mật khẩu](../features/accounts/server/password-reset.ts), [gửi email](../features/accounts/server/reset-mail.ts) |
| Thư viện, theo dõi và bộ sưu tập | [Danh sách thư viện](../features/library/components/reading-lists.tsx), [theo dõi](../features/library/components/follow-context.tsx), [bộ sưu tập](../features/library/components/collection.tsx) | [API thư viện](../features/library/server/routes.ts), [theo dõi](../features/library/server/follows.ts), [bộ sưu tập](../features/library/server/collections.ts) |
| Bình luận và báo lỗi chương | [Bình luận](../features/comments/components/comments.tsx), [hộp báo lỗi](../features/chapter-reports/components/report-dialog.tsx) | [Bình luận](../features/comments/server/comments.ts), [ghi và duyệt báo lỗi](../features/chapter-reports/server/reports.ts) |

### Quản trị và công cụ nội dung

| Chức năng | Frontend | Backend |
| --- | --- | --- |
| Trang quản trị và phân quyền | [Trang quản trị](../app/admin/page.tsx), [các tab quản trị](../features/admin/components/admin.tsx), [quản lý tài khoản](../features/admin/components/admin-accounts.tsx) | [Điểm vào API](../features/admin/server/routes.ts), [kiểm tra ADMIN/CONTRIBUTOR và chủ truyện](../features/admin/server/access.ts), [đổi vai trò](../features/admin/server/admin-users.ts) |
| Thêm, sửa truyện và chương, tải bìa hoặc audio | [Trình sửa truyện và chương](../features/admin/components/admin-novel-editor.tsx), [tải ảnh](../features/admin/components/novel-cover.tsx) | [Quản lý truyện](../features/admin/server/admin.ts), [quản lý chương và upload audio](../features/admin/server/admin-chapters.ts), [upload ảnh](../features/admin/server/admin-covers.ts) |
| Xử lý báo lỗi và lịch sử chỉnh sửa | [Danh sách báo lỗi](../features/chapter-reports/components/admin-reports.tsx), [nhật ký](../features/admin/components/admin-audit.tsx) | [Xử lý báo lỗi](../features/chapter-reports/server/reports.ts), [ghi nhật ký](../server/admin-audit.ts), [đọc nhật ký](../features/admin/server/audit.ts) |
| Sửa thông tin liên hệ | [Form quản trị liên hệ](../features/admin/components/admin-contact.tsx), [trang liên hệ](../app/contact/page.tsx) | [Đọc và lưu cài đặt liên hệ](../features/contact/server/contact-settings.ts) |
| Dịch, tạo giọng và tải MP3 | [Xưởng nội dung](../features/production/components/studio.tsx), [IndexedDB](../features/production/client/local-draft.ts), [nghe và tải audio](../features/production/components/audio-output.tsx), [mã hóa MP3](../features/production/client/mp3.worker.ts) | [API xưởng](../features/production/server/routes.ts), [dịch](../features/production/server/translation.ts), [tạo giọng](../features/production/server/speech.ts) |
| Đồng bộ truyện từ công cụ local | Công cụ đồng bộ gọi API bằng token. | [API đồng bộ](../features/publishing/server/routes.ts), [kiểm tra token](../features/publishing/server/token.ts) |

## Luồng một yêu cầu

Trình duyệt gọi API → `app/api/[...path]/route.ts` → `server/api.ts` → `features/<tính-năng>/server/routes.ts` → xử lý nghiệp vụ/SQL của tính năng → D1/R2.

Điểm vào giữ các HTTP method GET/HEAD/POST/PUT/DELETE hiện có. Điều phối giữ ưu tiên publisher/admin trước chính sách method và Origin chung. Token publisher, session, kiểm tra admin, giới hạn tải lên, quyền chủ sở hữu và bộ lọc truyện/chương công khai tiếp tục được kiểm tra ở server.

Khách lưu lịch sử nghe trong trình duyệt. Tài khoản đồng bộ tối đa 20 chương qua `listening_progress` trong D1. Trình phát gửi lượt khi đã phát đủ 120 giây nội dung hoặc nghe trọn chương từ đầu. Khi nghe tiếp, trình phát khôi phục thời lượng tích lũy và mã lần nghe. API ghi một bản ghi cho mỗi mã rồi tính lại tổng lượt của truyện. `chapter_reports` lưu báo lỗi và trạng thái xử lý của quản trị viên.

## Cập nhật truyện và hai loại ảnh

`coverUrl` là ảnh đại diện dọc (khuyến nghị 600 × 900, 2:3); `backgroundUrl` là ảnh bìa ngang (khuyến nghị 1600 × 900, 16:9). Thẻ truyện và poster dùng ảnh đại diện. Banner trang chủ và nền trang chi tiết dùng ảnh bìa; chưa có ảnh bìa thì dùng nền trung tính. Hai ô tải lên trong quản trị dùng chung `features/admin/components/novel-cover.tsx` và handler `features/admin/server/admin-covers.ts`, với endpoint `/api/admin/novels/:id/cover` hoặc `/background`. File JPG/PNG/WebP tối đa 8 MB được giữ nguyên; ảnh bìa mới phải có chiều rộng lớn hơn chiều cao.

Khi sửa ảnh hoặc metadata, SQL `json_set` chỉ cập nhật các trường liên quan trên dữ liệu hiện tại trong D1. Không ghi lại toàn bộ JSON đã đọc trước đó. `revision` vẫn chặn hai lần chỉnh sửa truyện xung đột. Ghi lượt nghe không cần tăng revision. Các lượt theo dõi nằm riêng trong `collection_items`. Đồng bộ publisher chỉ cập nhật metadata được gửi, giữ trường riêng của web và các override của quản trị; tổng chương/thời lượng/lượt nghe được tính lại từ bảng nguồn trong cùng transaction khi đồng bộ chương.

## Hai luồng nội dung

- **Đăng truyện/chương:** quản trị viên hoặc cộng tác viên có quyền với truyện nhập dữ liệu và chọn file MP3 hoặc WAV PCM16 chuẩn → API kiểm tra quyền và file → lưu metadata vào D1, media vào R2. Giới hạn file audio là 50 MB.
- **Dịch/tạo audio:** không cần truyện/chương → trình duyệt lưu bản làm việc vào IndexedDB theo tài khoản → gửi từng đoạn đến API có kiểm tra vai trò ADMIN hoặc CONTRIBUTOR → server gọi nhà cung cấp AI rồi trả bản dịch/PCM → trình duyệt lưu đoạn hoàn tất và tự mã hóa MP3 mono 96 kbps trong `client/mp3.worker.ts` để nghe/tải. `components/audio-output.tsx` quản lý Worker và Blob URL; không có bước chuyển đổi thủ công. API không ghi nội dung vào D1/R2 và không chạy đồng bộ catalog. Muốn đăng file vừa tạo, người dùng tải về rồi chọn file trong luồng đăng chương.

Mỗi tài khoản có một bản làm việc trong trình duyệt hiện tại. Chờ transaction IndexedDB hoàn tất trước khi gửi đoạn kế tiếp. Tiếp tục chỉ dùng lại các đoạn có cùng nội dung/giọng; sửa bản dịch thủ công bỏ checkpoint dịch. Đóng tab sẽ dừng xử lý, mở lại có thể tiếp tục các đoạn đã lưu. Bản làm việc không đồng bộ sang máy khác. Các bảng và media tạo bằng luồng cũ được giữ để tải audio cũ; các API ghi của luồng cũ trả HTTP 410.

## Quy tắc phụ thuộc

1. React/client và domain không import code trong `server/`, `db/`, môi trường Cloudflare hoặc crypto Node. ESLint kiểm tra ranh giới này.
2. Server dùng `types.ts` và quy tắc domain, không import React/component/hook. Các model Novel, Chapter, Account và AdminChapter nằm ngoài tệp giao diện/server.
3. Component đặc thù thuộc tính năng; thành phần giao diện phổ biến thuộc `components/`. Chỉ đưa hàm vào `shared/` khi thật sự dùng chung và không phụ thuộc một tính năng ở runtime.
4. SQL đặt trong server của tính năng sở hữu hành vi. `db/` giữ schema, binding và chuyển đổi dữ liệu dùng toàn ứng dụng. Thêm lớp truy vấn riêng khi logic đủ lớn hoặc được nhiều nơi dùng.
5. Dùng import trực tiếp đến tệp cần thiết; tránh barrel gom cả browser và server, tránh vòng import.
6. Giữ entrypoint/hạ tầng Sites, manifest hosting và migration cũ khi sửa tính năng. Không sửa code sinh ra trong `dist/`, `node_modules/` hay runtime state.

## Làm việc trên máy

Mở thư mục dự án trong VS Code, chạy `npm run dev` và dùng Ctrl+Shift+F tìm chữ trên giao diện hoặc đường dẫn API. Sau sửa, chạy kiểm tra phù hợp: `npm run typecheck`, `npm test`, `npm run lint`, `npm run build`; bộ API/integration dùng SQLite/R2 giả lập và không gửi email thật. `npm run test:coverage` vẫn tính các server/domain module ở vị trí mới. Browser E2E được cấu hình trong `playwright.config.ts`.

Lịch cập nhật GitHub chạy hằng tuần theo cấu hình dự án. Cập nhật ngoài lịch cần yêu cầu của chủ dự án. Công bố bản online qua Sites là thao tác triển khai riêng.
