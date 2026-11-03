# Bản đồ mã nguồn Ghiền Audio

Dự án là một ứng dụng Vinext/React chạy trên Cloudflare Workers, tổ chức code theo tính năng. D1 lưu dữ liệu, R2 lưu ảnh và MP3. Các mô-đun được build và triển khai cùng nhau. Cấu trúc này không thay đổi URL trang/API, cookie, khóa localStorage, dữ liệu hay các migration đã phát hành.

## Cấu trúc

```text
app/                         URL trang, layout, globals.css, API entrypoint
features/
  accounts/                  Đăng nhập, hồ sơ, nhãn thành viên, quên mật khẩu
  catalog/                   Trang chủ, tìm kiếm, mới cập nhật, xếp hạng
  novels/                    Chi tiết, bìa/thẻ truyện, kiểu Novel/Chapter, media
  listening/                 Player, tiếp tục nghe local, ghi nhận nghe xong
  chapter-reports/           Báo lỗi chương, giới hạn 3 bản ghi/chương và hộp thư admin
  comments/                  Bình luận, trả lời và kiểm tra quyền thao tác
  library/                   Theo dõi, lưu truyện, bộ sưu tập
  admin/                     Quản trị truyện/chương, mẫu trình bày
  production/                Dịch, biên tập, tạo giọng AI và phát hành trong trang quản trị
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

| Yêu cầu | Tệp chính |
|---|---|
| Đổi khoảng cách/màu/font | `app/globals.css` |
| Header, menu toàn web | `components/shell.tsx`, `components/mobile-navigation.tsx` |
| Banner, mới cập nhật, tất cả truyện, xếp hạng | `features/catalog/components/` |
| Bìa và thẻ truyện dùng chung | `features/novels/components/cover.tsx`, `novel-card.tsx` |
| Trang chi tiết/chọn chương | `features/novels/components/novel-detail.tsx` |
| Phát audio và lưu vị trí trên thiết bị | `features/listening/components/player-context.tsx`, `player.tsx` |
| Ghi nhận nghe hết chương | `features/listening/client/completion-sync.ts`, `server/listening-completions.ts` |
| Đăng ký/đăng nhập/quên mật khẩu | `features/accounts/components/`, `features/accounts/server/` |
| Tên hiển thị, nhãn và ảnh hồ sơ | `features/accounts/domain/`, `components/profile.tsx`, `server/profile.ts` |
| Bình luận và trả lời | `features/comments/components/comments.tsx`, `server/comments.ts` |
| Thư viện và bộ sưu tập | `features/library/components/`, `features/library/server/` |
| Admin và thêm chương MP3 | `features/admin/components/`, `features/admin/server/` |
| Dịch và tạo giọng trực tuyến | `features/production/components/studio.tsx`, `server/studio.ts`, `server/translation.ts`, `server/speech.ts` |
| Đồng bộ từ local | `features/publishing/server/routes.ts` |
| Cấu trúc database | `db/schema.ts` và migration mới trong `drizzle/` |

Các tệp đường dẫn rút gọn ở cột cuối nằm trong tính năng tương ứng. CSS được giữ ở vị trí hiện tại để refactor cấu trúc không đổi thứ tự cascade.

## Luồng một yêu cầu

Trình duyệt gọi API → `app/api/[...path]/route.ts` → `server/api.ts` → `features/<tính-năng>/server/routes.ts` → xử lý nghiệp vụ/SQL của tính năng → D1/R2.

Điểm vào giữ các HTTP method GET/HEAD/POST/PUT/DELETE hiện có. Điều phối giữ ưu tiên publisher/admin trước chính sách method và Origin chung. Token publisher, session, kiểm tra admin, giới hạn tải lên, quyền chủ sở hữu và bộ lọc truyện/chương công khai tiếp tục được kiểm tra ở server.

Tiến độ nghe dở chỉ lưu trên thiết bị; chỉ sự kiện nghe hết chương được gửi lên cloud. Database gồm 11 bảng; chapter_reports lưu chung báo lỗi và trạng thái xử lý của admin, không tạo bảng thông báo riêng.

## Quy tắc phụ thuộc

1. React/client và domain không import code trong `server/`, `db/`, môi trường Cloudflare hoặc crypto Node. ESLint kiểm tra ranh giới này.
2. Server dùng `types.ts` và quy tắc domain, không import React/component/hook. Các model Novel, Chapter, Account và AdminChapter nằm ngoài tệp giao diện/server.
3. Component đặc thù thuộc tính năng; thành phần giao diện phổ biến thuộc `components/`. Chỉ đưa hàm vào `shared/` khi thật sự dùng chung và không phụ thuộc một tính năng ở runtime.
4. SQL đặt trong server của tính năng sở hữu hành vi. `db/` giữ schema, binding và chuyển đổi dữ liệu dùng toàn ứng dụng. Thêm lớp truy vấn riêng khi logic đủ lớn hoặc được nhiều nơi dùng.
5. Dùng import trực tiếp đến tệp cần thiết; tránh barrel gom cả browser và server, tránh vòng import.
6. Giữ entrypoint/hạ tầng Sites, manifest hosting và migration cũ khi sửa tính năng. Không sửa code sinh ra trong `dist/`, `node_modules/` hay runtime state.

## Làm việc trên máy

Mở thư mục dự án trong VS Code, chạy `npm run dev` và dùng Ctrl+Shift+F tìm chữ trên giao diện hoặc đường dẫn API. Sau sửa, chạy kiểm tra phù hợp: `npm run typecheck`, `npm test`, `npm run lint`, `npm run build`; bộ API/integration dùng SQLite/R2 giả lập và không gửi email thật. `npm run test:coverage` vẫn tính các server/domain module ở vị trí mới. Browser E2E được cấu hình trong `playwright.config.ts`.

Theo yêu cầu chủ dự án: giữ thay đổi local và chỉ cập nhật GitHub khi người dùng yêu cầu. Công bố bản online là thao tác triển khai riêng.
