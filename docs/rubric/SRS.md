# SRS — Đặc tả yêu cầu Ghiền Audio

Phiên bản 1.0; ngày rà soát 13/10/2026. Tài liệu phục vụ TC2.1 và hồ sơ số 6 của [rubric nguồn](rubric-source.md). Đây là đặc tả đối chiếu mã nguồn và mục tiêu nghiệm thu đề xuất; không phải xác nhận UAT, số liệu người dùng hay bản cam kết có chữ ký ở Bước 3.

## 1. Mục tiêu và ranh giới sản phẩm

Ghiền Audio giúp người nghe khám phá truyện tiếng Việt, nghe chương đã phát hành, lưu vị trí và quản lý truyện quan tâm. Quản trị viên quản lý metadata, khả năng hiển thị, thứ tự trang chủ và chương MP3. Nhu cầu người dùng hiện được mô tả như giả thuyết sản phẩm; cần phỏng vấn/khảo sát thật để kết luận TC1.

Có **hai cơ sở mã khác nhau**. Không thay tên bảng hay luồng của một cơ sở mã để mô tả cơ sở mã còn lại:

| Mã phạm vi | Cơ sở mã khi rà soát | Vai trò thực tế |
|---|---|---|
| P — public | `C:/Users/phuc/Documents/ChatGPT/ghiền audio/work/ghien-audio-site` | App Router qua Vinext, React, Cloudflare Worker, D1 metadata và R2 media; tài khoản LISTENER/ADMIN, collections, comments/profile, quản trị chương cloud, nhận publisher sync |
| L — local | `C:/Users/phuc/Documents/ChatGPT/ghiền audio` | Monorepo Next.js, PostgreSQL, worker Node.js, adapter HTTP LLM/TTS local và FFmpeg; sản xuất bản dịch/audio, QC, publish trong DB local |

Trong các đường dẫn truy vết dưới đây, `P:` và `L:` luôn chỉ hai gốc trên. Mã nguồn tồn tại được ghi là **Có mã**. Chỉ chuyển sang **Đã nghiệm thu** khi có báo cáo chạy đúng commit, môi trường và tiêu chí chấp nhận. Phiên rà soát tài liệu này không thực hiện UAT hoặc suy luận model thật.

Không có bằng chứng rằng bấm publish trong Studio local tự đồng bộ website public. Public nhận MP3/metadata qua `/api/sync`; kết nối vận hành giữa hai bên phải được kiểm thử riêng. Không có model weights/voice license được chứng minh trong tài liệu này. Public không cung cấp Studio dịch/TTS. Thu tiền, native app, đọc toàn văn public, recommendation ML, mạng xã hội đầy đủ và đánh giá sao không nằm trong chức năng public đã đối chiếu.

## 2. Tác nhân và dữ liệu sở hữu

| Tác nhân | Quyền và giới hạn |
|---|---|
| Khách | Đọc catalog/chi tiết/bình luận, nghe audio đã phát hành; lưu progress/library/collections theo cookie khách |
| LISTENER | Các thao tác của khách; tài khoản, hồ sơ, đăng/sửa/gỡ bình luận của mình; dữ liệu cá nhân theo `account:<userId>` |
| ADMIN public | Sửa catalog/trang chủ/chương, upload MP3, nhập/hoàn tác bộ truyện xem trước, gỡ bình luận vi phạm |
| Publisher | Bearer `PUBLISH_TOKEN` phía server; sync audio/cover/catalog, khởi tạo ADMIN đầu tiên; không thay thế session người nghe |
| ADMIN/EDITOR local | Đăng nhập staff, import text, sửa/duyệt, enqueue và QC; publish local chỉ ADMIN |
| Worker local | Claim job có lease, gọi endpoint loopback, xử lý FFmpeg và ghi kết quả có kiểm tra lease |
| Dịch vụ email cấu hình | Gửi reset link qua SMTP2GO hoặc Apps Script; sự có mặt của adapter không chứng minh email đang giao thành công |

## 3. Use case public và acceptance criteria

Các AC là điều kiện kiểm thử; **chưa coi là kết quả PASS**. Mỗi use case có ít nhất luồng thuận, ca âm hoặc ca biên và truy vết code.

### P-01 — Khám phá, tìm và lọc truyện

Khách nhập tên truyện/alias/tác giả/thể loại/tag, chọn thể loại/trạng thái và kiểu sắp xếp.

- AC1: `/api/catalog?q=...` trả chỉ truyện `visible=1`; truy vấn không phân biệt hoa thường, dấu tiếng Việt, `đ/d`.
- AC2: tìm kiếm không có kết quả hiển thị trạng thái rỗng; request lỗi hiển thị thông báo; kết quả không chứa raw chapter/text sản xuất.
- AC3: lọc trạng thái/thể loại trên trang search; sắp xếp tên dùng locale `vi`, nghe nhiều dùng `listeningCount` từ metadata. Catalog endpoint hiện chỉ lấy 200 dòng mới nhất trước khi lọc; đây là giới hạn được công bố, không phải tìm toàn DB.
- AC4: `/api/catalog/all` chia trang 45 truyện, tổng/trang nhất quán; trang sai định dạng hoặc ngoài biên được clamp.

Truy vết: `P:app/api/[...path]/route.ts` nhánh `catalog`, `catalog/all`; `P:features/catalog/domain/catalog-pagination.ts`; `P:features/catalog/components/search.tsx`, `all-novels.tsx`, `search-suggestions.tsx`. Lưu ý sort `recent` ở search giữ thứ tự API rowid, chưa bảo đảm `updatedAt` mới nhất — nợ TD-02.

### P-02 — Chi tiết truyện và phân biệt truyện xem trước

- AC1: UUID hợp lệ và truyện hiển thị trả metadata và danh sách chương `PUBLISHED` có audio key, tăng dần theo số chương; truyện ẩn/không tồn tại trả 404.
- AC2: truyện không có audio hiện “Sắp ra mắt” hoặc “Đang cập nhật” theo `audioReleaseStatus/isPreview`; không hiển thị nút phát như có MP3.
- AC3: truyện có audio dùng nhãn trạng thái ONGOING/COMPLETED/PAUSED; `chapterCount` phản ánh chương đã publish có key.

Truy vết: `P:app/novels/[id]/page.tsx`; `P:features/novels/components/novel-detail.tsx`; `P:features/novels/domain/novel-status.ts`; API nhánh `novels/`.

### P-03 — Phát audio liên tục và điều khiển

- AC1: chỉ chapter có `audioUrl` được phát; cùng một phần tử `<audio>` ở provider gốc tồn tại khi chuyển route nội bộ.
- AC2: pause/resume, tua trong biên, trước/sau; nút chương trước/sau bị vô hiệu tại biên queue. Queue loại chapter không có audio.
- AC3: chọn tốc độ 0.75/1/1.25/1.5/1.75/2, âm lượng 0–1, auto-next và hẹn giờ 15/30/45/60 phút; khi hết giờ audio pause; hết queue không tạo chapter giả.
- AC4: play bị browser từ chối hoặc media lỗi trả thông báo; phục hồi track từ storage không tự phát trước tương tác người dùng. GET/HEAD media chỉ phục vụ truyện visible + chapter PUBLISHED; Range có thể trả 206 với Content-Range.

Truy vết: `P:components/shell.tsx`, `player-context.tsx` (`play`, `seek`, `save`, `onEnded`), `player.tsx`; API nhánh `media/`.

### P-04 — Lưu tiến độ, lịch sử và tiếp tục nghe

- AC1: lưu local mỗi 10 giây khi đang phát, khi pause/tua/chuyển chapter và pagehide; pagehide chỉ lưu local, không hứa server đã nhận.
- AC2: POST progress xác minh cặp chapter/novel visible và PUBLISHED; position hữu hạn, không âm, clamp không vượt duration metadata phía server; chương đã gỡ trả 404.
- AC3: GET chỉ trả progress của listener hiện tại, tối đa 100 item gần đây. Local storage giới hạn 100 chapter; lỗi storage hoặc network có thông báo đồng bộ rõ ràng.
- AC4: tiếp tục chapter gần kết thúc (còn dưới 5 giây) có thể bắt đầu lại từ 0 theo player; thời lượng đang nghe lấy loadedmetadata. Reset/xóa storage làm mất fallback trên thiết bị.

Truy vết: `P:features/listening/components/player-context.tsx`, `listening.tsx`; API nhánh `progress`; `P:features/accounts/server/auth.ts:listenerIdentity`.

### P-05 — Theo dõi và yêu thích

- AC1: bật/tắt `follow` hoặc `favorite` cho truyện visible là thao tác idempotent với PK `(listener, novel_id, kind)`.
- AC2: truyện không tồn tại/ẩn bị từ chối khi thay đổi; GET chỉ trả dữ liệu của listener hiện tại và truyện visible.
- AC3: POST khác Origin bị từ chối; không nhận listener do client chọn.

Truy vết: API nhánh `library`; `P:features/library/components/collection.tsx`, `novel-detail.tsx`; `P:db/schema.ts:library`.

### P-06 — Tạo và quản lý danh sách riêng

- AC1: tạo, đổi tên, xóa danh sách của mình; tên 1–70 ký tự, Unicode NFC và gom whitespace; `name_key` không phân biệt hoa thường tiếng Việt, trùng tên trả 409.
- AC2: tối đa 50 danh sách/listener và 200 truyện/danh sách. Thêm lại một truyện đã có không nhân đôi; batch items loại ID trùng và kiểm tra truyện visible.
- AC3: danh sách không thuộc listener trả 404; xóa cascade item; truyện bị ẩn không hiện trong kết quả đọc.

Truy vết: `P:features/library/server/collections.ts:readCollections/writeCollection`; `P:features/library/components/reading-lists.tsx`; API `collections`.

### P-07 — Đăng ký, đăng nhập, đăng xuất và nhập dữ liệu khách

- AC1: email trim/lowercase, tối đa 254 ký tự; đăng ký password 12–128; tên 2–16 grapheme không tính whitespace. Email unique; trùng trả 409.
- AC2: mật khẩu sai hoặc email lạ cùng thông báo 401; hash password dùng scrypt với salt. Session lưu digest, cookie HttpOnly/SameSite=Lax, Secure ở production; thường 7 ngày, remember 30 ngày.
- AC3: giới hạn cửa sổ 15 phút: 10 lần/email; IP 10 đăng ký hoặc 50 đăng nhập; vượt trả 429. POST thiếu/khác Origin bị từ chối.
- AC4: khi `importGuest=true`, chỉ merge progress/library/collections của cookie khách trên browser hiện tại; progress mới hơn được giữ, tên list trùng được hợp nhất trong giới hạn. Sau merge xoay cookie khách; logout thu hồi session hiện tại và tạo danh tính khách mới.

Truy vết: `P:features/accounts/server/auth.ts`, `password-crypto.ts`, `display-name.ts`; `P:features/accounts/components/account.tsx`, `account-menu.tsx`; API `auth/*`.

### P-08 — Khôi phục mật khẩu qua email

- AC1: email đăng ký và email không tồn tại nhận cùng thông báo chung sau validation/rate limit khi mail đã cấu hình. Thiếu cấu hình mail trả 503, không báo gửi thành công.
- AC2: link chứa token random 32 byte trong URL fragment; DB chỉ giữ SHA-256 token, hạn 30 phút. Reset token sai/hết hạn/đã dùng bị từ chối.
- AC3: reset hợp lệ đổi hash password 12–128 ký tự, thu hồi mọi session và reset token của user trong D1 batch; yêu cầu đăng nhập lại.
- AC4: rate limit request IP 10/15 phút, email 3/giờ và 1/phút; redeem IP 20/15 phút. Email delivery lỗi xóa token của lần gửi và log không chứa token/email. Không lấy phản hồi API chung làm bằng chứng thư đã tới inbox.

Truy vết: `P:features/accounts/server/password-reset.ts`, `reset-mail.ts`, `catalog-store.ts:mailConfiguration`; `P:features/accounts/components/password-recovery.tsx`; `/forgot-password`, `/reset-password`.

### P-09 — Hồ sơ cá nhân và nhãn thành viên

- AC1: chỉ user đăng nhập đọc/sửa profile; tên theo P-07, bio tối đa 300; cập nhật/remove avatar/banner chỉ tác động user session.
- AC2: badge phải nằm trong `MEMBER_BADGES`; đây là nhãn tự chọn, không chứng minh role hay thành tích.
- AC3: avatar WebP tĩnh ≤1 MiB, kích thước tối đa 512×512; banner ≤2 MiB, tối đa 1600×1600; đọc đủ stream, kiểm tra header/dimension, tối đa 20 upload/user/giờ; lỗi trả 400/413/429.
- AC4: ảnh chỉ phục vụ nếu key hiện còn được user tham chiếu. Thống kê profile được tính từ library/comments/progress thực, không nhập client.

Truy vết: `P:features/comments/server/comments.ts:profileAction/memberBadgeAction/uploadProfileImage/readProfileImage`; `P:features/accounts/domain/member-badges.ts`; `P:features/accounts/components/profile.tsx`, `member-badge-picker.tsx`.

### P-10 — Bình luận, trả lời, chỉnh sửa và kiểm duyệt

- AC1: khách đọc bình luận truyện visible; tạo/trả lời yêu cầu session; body trim 1–2000. Chỉ trả lời bình luận gốc chưa gỡ của cùng truyện, một tầng reply.
- AC2: tối thiểu 30 giây giữa hai bài đăng và tối đa 20 bài/user/giờ bằng conditional insert; vượt trả 429. Trang 20 item; top-level mới nhất trước, reply cũ nhất trước.
- AC3: tác giả sửa bài với `updatedAt` hiện tại; stale trả 409; tác giả gỡ của mình hoặc ADMIN gỡ bài người khác. Truy cập trái quyền trả 404.
- AC4: tác giả hoàn tác việc tự gỡ trong 5 phút; không hoàn tác bài ADMIN gỡ. Bài gốc gỡ vẫn hiện placeholder khi còn reply sống. `/comments?mine=1` chỉ trả bài còn sống của người đăng nhập.

Truy vết: `P:features/comments/server/comments.ts:commentsAction`; `P:features/comments/components/comments.tsx`; `P:app/comments/page.tsx`.

### P-11 — Bảng xếp hạng

- AC1: period chỉ `day/week/month`, tương ứng cửa sổ 1/7/30 ngày trước thời điểm truy vấn; mặc định month, giá trị khác trả 400.
- AC2: top tối đa 7 truyện visible; điểm = số listener DISTINCT có progress >0 trên chapter PUBLISHED trong cửa sổ. Đồng điểm sắp `updatedAt` giảm dần rồi novel ID.
- AC3: không trình bày số này như số lần nghe, nghe hoàn tất hoặc tổng user thật; cookie guest khác nhau có thể là cùng một người.

Truy vết: API nhánh `rankings`; `P:features/catalog/components/story-ranking.tsx`.

### P-12 — Quản trị metadata và trang chủ

- AC1: thiếu session trả 401, LISTENER trả 403; admin chỉnh truyện với revision hiện tại, validation fields và thể loại trong tập cho phép; stale revision trả 409.
- AC2: ẩn truyện làm public catalog/detail/media không còn truy cập; thay đổi lưu `admin_overrides` để publisher sync giữ metadata do ADMIN sửa.
- AC3: lưu `home_recent` với mode auto/priority/manual và tối đa 200 UUID tồn tại, không trùng; revision stale trả 409; ghi audit thành công cùng batch.
- AC4: public chọn tối đa 8 truyện recent. Code hiện coi priority/manual cùng tập ưu tiên rồi sort updatedAt; chưa có cơ chế manual giữ đúng thứ tự IDs — nợ TD-03.

Truy vết: `P:features/admin/server/admin.ts:requireAdmin/adminAction/saveHome`; `P:features/catalog/domain/home-recent.ts`; `P:features/admin/components/admin.tsx`, `admin-novel-editor.tsx`, `recent-carousel.tsx`.

### P-13 — Quản trị chương MP3 trên public

- AC1: ADMIN upload PUT MP3 ≤50 MiB, có content-length đúng, MIME phù hợp và header ID3/frame sync. Stream không đủ/thừa byte bị từ chối và dọn object lần upload.
- AC2: upload chỉ tạo object, chưa xuất bản. Khi lưu chapter, novel revision phải đúng; số chương integer 0–1.000.000, unique trong truyện, title 1–300.
- AC3: MP3 mới phải thuộc novel/chapter và metadata `uploadedBy` của ADMIN hiện tại; publish yêu cầu key và duration >0 (≤86400 giây khi nhập mới); draft không xuất hiện public.
- AC4: save chuyển `managed_by='cloud'`; refresh tổng chapter/duration từ chapter PUBLISHED có key và audit trong batch. Preview audio admin phải qua `requireAdmin`.

Truy vết: `P:features/admin/server/admin-chapters.ts`; API regex upload/admin audio; `P:features/admin/components/admin-novel-editor.tsx`.

### P-14 — Publisher đồng bộ catalog, cover và audio

- AC1: mọi `/sync*` yêu cầu Bearer token đúng; thiếu/sai trả 401. JSON body ≤400.000 byte; batch sync 1–80 chapter.
- AC2: upload cover WebP ≤8 MiB/audio MP3 ≤50 MiB với key đúng regex; sync metadata chỉ chấp nhận chapter có object đã tồn tại, novel/chapter IDs và prefix khớp, không trùng chapter ID/number.
- AC3: sync giữ chapter `managed_by='cloud'`; xung đột số với cloud trả 409; chỉ xóa chapter publisher vắng trong snapshot gửi. Xóa truyện có chapter cloud bị từ chối 409.
- AC4: cập nhật novel giữ admin override; cover chỉ được trỏ tới key đã tồn tại đúng novel. Admin bootstrap chỉ nâng role cho user đã đăng ký khi chưa có ADMIN nào; luôn audit.

Truy vết: API nhánh `sync`; `P:features/admin/server/admin.ts:bootstrapAdmin`; `P:features/admin/server/admin-chapters.ts:refreshNovelAudio`. Đây là API máy-máy; không phải worker AI đang chạy trên cloud.

### P-15 — Nhập và hoàn tác bộ catalog xem trước

- AC1: chỉ ADMIN; import dùng `previewNovels`, insert idempotent, hiển thị bộ preview và ẩn tập truyện thay thế; lưu backup lần đầu và audit.
- AC2: preview không sinh audio chapter; thông báo nêu chưa có audio. Restore ẩn preview và khôi phục visible từ backup của truyện cũ.
- AC3: restore khi chưa backup trả thông báo không có việc cần hoàn tác; không lấy bộ preview làm minh chứng full catalog có audio.

Truy vết: `P:features/admin/server/preview-import.ts`, `preview-novels.ts`; `P:features/admin/server/admin.ts` nhánh `admin/preview-import`.

### P-16 — Trạng thái lỗi và health

- AC1: `GET/HEAD /api/health` kiểm tra D1 có bốn bảng novels/chapters/users/progress và R2 HEAD; thành công trả 200, bindings/schema/R2 lỗi hoặc quá 2500 ms trả 503 chung; HEAD không có body, no-store, không lộ lỗi hoặc cấu hình. Phương thức khác trả 405.
- AC2: validation trả 400, không có quyền 401/403, không thấy 404, conflict 409; lỗi ngoài các nhóm được xử lý trả 503 với lời nhắn chung và `Cache-Control:no-store`.
- AC3: UI resource có loading/empty/error; thông tin private trả cache private/no-store theo các API cá nhân, không đưa exception/raw secret ra public.

Truy vết: API `handle` và catch; `P:server/health.ts`; `P:shared/api/client.ts:useResource/api`; `P:app/error.tsx`, `not-found.tsx`; `tests/unit/health.test.ts`, `tests/api/routes.test.ts`.

## 4. Use case local — có mã, cần nghiệm thu tích hợp riêng

| ID / tác vụ | Acceptance criteria bắt buộc trước khi ghi hoàn tất | Truy vết |
|---|---|---|
| L-01 Staff và import | Login chỉ ADMIN/EDITOR không disabled; create novel qua schema; import number >0, unique; raw normalized/hash được giữ; trái role/origin/schema bị chặn | `L:apps/web/lib/router.ts`, `auth.ts`; `packages/database/src/catalog.ts`; migration 001 |
| L-02 Dịch | Queue có chapter hợp lệ, không job production khác đang active; claim lease; endpoint loopback trả text không rỗng/truncated; completed tạo TRANSLATION version và trạng thái TRANSLATED; không tự approve. Nghiệm thu riêng EN và ZH bằng model thật, có model/input/output/rights evidence | `L:packages/database/src/production.ts:queueTranslation`; `jobs.ts`; `apps/worker/src/translation.ts`, `providers.ts` |
| L-03 Sửa và duyệt text | Sửa khi không active job tạo EDITED version, xóa pointers approved/audio; approve tạo APPROVED version mới từ translation/edit gần nhất; text rỗng và chuyển trạng thái trái phép bị chặn | `L:packages/database/src/production.ts:saveEdit/approveText`; `packages/core/src/state.ts`, `schemas.ts` |
| L-04 TTS và regenerate | Chỉ text đã duyệt + voice enabled; segment ràng buộc text_version_id; voice/settings/hash đổi vô hiệu audio segment cần đổi; regenerate không cho đổi source text chưa duyệt, audio version mới; endpoint thật phải trả WAV hợp lệ, FFmpeg/ffprobe hoàn thành và nghe được tiếng Việt | `L:packages/database/src/production.ts:queueAudio/regenerateSegment`; migration 003; `apps/worker/src/runner.ts`, `audio.ts`, `providers.ts` |
| L-05 Preview/Text→Voice | Staff gửi text/voice/speed hợp lệ; PREVIEW job độc lập, không fake novel/chapter; chỉ completed result audio positive mới preview/download; failure hiện trạng thái, không thông báo inference thành công khi worker/model thiếu | `L:apps/web/lib/router.ts` nhánh `admin/voice`, studio preview; `packages/database/src/production.ts:queuePreview`; `apps/worker/src/runner.ts` |
| L-06 QC và publish | QC chỉ khi mọi current segment READY, có path/duration và đúng approved text version; publish chỉ ADMIN + rights OWNED/LICENSED/PUBLIC_DOMAIN + takedown NONE + active audio version QC APPROVED. Thiếu điều kiện trả 409; public local projection không trả raw/final text | `L:packages/database/src/production.ts:approveAudio/publish`; `packages/core/src/state.ts:assertRights`; `apps/web/lib/dto.ts` |
| L-07 Vận hành job | Claim SKIP LOCKED, attempt tăng và lease token mới; heartbeat/complete stale lease bị từ chối; retry delay exponential cap 300s, max_attempts mặc định 3; cancel thu hồi lease, late result không commit; job FAILED/CANCELLED mới manual retry | `L:packages/database/src/jobs.ts`; `packages/core/src/state.ts:retryDelayMs`; `apps/worker/src/index.ts` |
| L-08 Nghe bản local | Catalog chỉ nội dung được phép publish; player/Range/progress/library local hoạt động với DB và storage local; chạy route persistence/restore thật. Không suy ra kết quả này chứng minh cùng tính năng trên bản P | `L:apps/web/lib/router.ts`, `dto.ts`; `apps/web/components/player-context.tsx`; `packages/database/src/catalog.ts`; `tests/e2e/player.spec.ts` |

## 5. Business rules đã đối chiếu

| Mã | Quy tắc | Mã nguồn |
|---|---|---|
| BR-01 | Public chỉ trả novel visible; audio chỉ từ chapter PUBLISHED thuộc novel visible | P API catalog/detail/media/progress |
| BR-02 | Khách dùng cookie random; account dùng `account:<uuid>`; client không chọn owner | P `features/accounts/server/auth.ts:listenerIdentity` |
| BR-03 | Session/token reset DB chỉ giữ hash; logout/reset có thu hồi session theo use case | P `features/accounts/server/auth.ts`, `password-reset.ts` |
| BR-04 | LISTENER không gọi được admin; role server kiểm tra từng mutation | P `features/admin/server/admin.ts:requireAdmin` |
| BR-05 | Collection riêng, tên normalized unique, tối đa 50×200 | P `features/library/server/collections.ts` và schema |
| BR-06 | Bình luận một tầng, edit optimistic updatedAt, undo tự gỡ 5 phút | P `features/comments/server/comments.ts` |
| BR-07 | Novel/home/chapter cloud save kiểm tra revision; audit chỉ khi change xảy ra | P `features/admin/server/admin.ts`, `admin-chapters.ts` |
| BR-08 | Cloud chapter ownership thắng sync publisher; number unique trong novel | P API sync và `db/schema.ts:chapters_novel_number` |
| BR-09 | Local publish phải qua quyền nội dung và QC phiên bản; public cloud hiện kiểm tra publish/audio/visible, **chưa có quyền/QC workflow tương đương trong schema D1** | L `production.ts:publish`; P `admin-chapters.ts` |
| BR-10 | Local không gọi paid/cloud provider qua adapter hiện tại; URL loopback, provider local; không kết luận từ URL rằng operator không forward request | L `apps/worker/src/providers.ts`, `packages/core/src/config.ts` |
| BR-11 | Local output chỉ commit với lease còn sống và audio version đúng; không hứa inference exactly-once | L `packages/database/src/jobs.ts:ownedJob/completeJob` |
| BR-12 | Ranking public là distinct listener progress, metadata `listeningCount/followers` không mặc định là phép đếm trực tiếp hiện thời | P API `rankings`, `library`; `shared/api/client.ts:Novel` |

## 6. Từ điển dữ liệu public D1

Nguồn sự thật: `P:db/schema.ts` và `P:drizzle/*.sql`; kiểu bên dưới là kiểu lưu SQL. `text JSON` là cột TEXT chứa JSON, không phải bảng quan hệ con. Timestamps dùng chuỗi ISO UTC trong các service. FK listener ở progress/library/collections là **không có** vì bao gồm khách; quan hệ với users chỉ mang tính logic cho `account:`.

| Bảng | Trường, kiểu, null/default | Khóa, ràng buộc và ý nghĩa |
|---|---|---|
| novels | `id text`; `data text JSON NOT NULL`; `visible integer NOT NULL=1`; `admin_overrides text JSON NOT NULL='{}'`; `revision integer NOT NULL=0` | PK id; data public metadata; visible 0/1 do service; admin patch giữ qua sync |
| chapters | `id text`; `novel_id text NOT NULL`; `data text JSON NOT NULL`; `audio_key text NOT NULL`; `managed_by text NOT NULL='publisher'`; `revision integer NOT NULL=0` | PK id; FK novels cascade; unique `(novel_id,json_extract(data,'$.number'))`; quản lý publisher/cloud |
| progress | `listener text NOT NULL`; `chapter_id text NOT NULL`; `position real NOT NULL`; `updated_at text NOT NULL` | PK `(listener,chapter_id)`; FK chapter cascade; position seconds server clamp |
| library | `listener text NOT NULL`; `novel_id text NOT NULL`; `kind text NOT NULL` | PK `(listener,novel_id,kind)`; FK novels cascade; enum follow/favorite tại schema request |
| collections | `id text`; `listener text NOT NULL`; `name text NOT NULL`; `name_key text NOT NULL`; `created_at text NOT NULL` | PK id; unique `(listener,name_key)`; không FK user |
| collection_items | `collection_id text NOT NULL`; `novel_id text NOT NULL` | PK hai trường; FK collection/novel cascade |
| users | `id text`; `email/name/password_hash/created_at text NOT NULL`; `avatar_key/banner_key text NULL`; `bio text NOT NULL=''`; `member_badge text NOT NULL='newbie'`; `role text NOT NULL='LISTENER'` | PK id; unique email; password scrypt; media keys R2; role ADMIN/LISTENER tại service |
| user_sessions | `token_hash text`; `user_id text NOT NULL`; `expires_at text NOT NULL` | PK hash; FK users cascade; index user/expiry; token gốc chỉ cookie |
| auth_attempts | `key text`; `count integer NOT NULL`; `expires_at text NOT NULL` | PK key; index expiry; quota auth/reset/upload, hết hạn dọn trong service |
| site_settings | `key text`; `value text JSON NOT NULL`; `revision integer NOT NULL=1`; `updated_at text NOT NULL` | PK key; `home_recent`, backup preview; revision CAS |
| admin_audit | `id text`; `actor/action/target/details/created_at text NOT NULL` | PK id; details JSON; index time; actor có thể UUID hoặc publisher, không FK |
| password_reset_tokens | `token_hash text`; `user_id text NOT NULL`; `created_at/expires_at text NOT NULL` | PK hash; FK users cascade; index user/expiry; dùng một lần |
| comments | `id text`; `novel_id/user_id/parent_id text NULL`; `body/created_at/updated_at text NOT NULL`; `deleted_at/deleted_by text NULL` | PK id; FK novel/user/self cascade; index novel/user/parent + time; API tạo luôn có novel/user; soft remove |

### DTO JSON và object key

| Đối tượng | Trường và miền giá trị trong đường ghi đã đối chiếu |
|---|---|
| Novel `data` | UUID id; title 1–300; author ≤300; alias nullable; sourceLanguage ≤12; description ≤10000; genres ≤30×100; tags ≤50×100; status admin ONGOING/COMPLETED/PAUSED; chapterCount integer ≥0; totalDurationSeconds/listeningCount/followers ≥0; voiceName/coverUrl/updatedAt tùy nguồn; isPreview/audioReleaseStatus tùy preview/admin |
| Chapter `data` | UUID id/novelId; number ≥0 (admin cap 1.000.000); title ≤300; PUBLISHED/DRAFT trong cloud management; durationSeconds ≥0 draft, >0 publish; publishedAt ISO/null. `audioUrl` được dựng khi trả DTO, không phải cột DB riêng |
| Home config | `{mode:auto|priority|manual,ids:UUID[]}` ≤200 và không duplicate; revision nằm ngoài config |
| Progress DTO | `{novel,chapter,positionSeconds,durationSeconds,updatedAt}`; duration đọc từ metadata chapter trong API, media runtime trong player |
| Comment DTO | id, novelId, parentId, body/placeholder, deleted, replyCount, timestamps, author public profile; không trả password/token/email |
| Audio key | `<novelId>/<chapterId>/<64 hex>.mp3`; publisher dùng pattern; upload admin tạo random key và customMetadata uploader/chapter/novel/time; 64 hex ở admin **không được mô tả là checksum nội dung** |
| Cover key | `covers/<novelId>/<64 hex>.webp` |
| Profile key | `profiles/<userId>/avatar|banner/<SHA-256 bytes>.webp` |
| Storage browser | `ghien-audio:player:v1`, `ghien-audio:progress:v1` có suffix account identity khi có; `ghien-audio:identity:v1` dùng scope local |

Tính hợp lệ ở nhiều trường được service kiểm tra bằng Zod; SQLite chưa có CHECK enum cho mọi cột TEXT. Cần giữ distinction này khi giải thích ERD.

### Từ điển local PostgreSQL tách biệt

Nguồn đầy đủ từng trường: `L:packages/database/migrations/001_foundation.sql`, `002_prompts.sql`, `003_segment_text_versions.sql`. Tài liệu [data-model hiện có](../architecture/data-model.md) là kế hoạch mở rộng; chỉ migration đã có dưới đây được coi là schema thực.

| Nhóm / bảng đã có | Dữ liệu và khóa quan trọng |
|---|---|
| users, sessions, rate_limits | users UUID/email unique/role ADMIN-EDITOR-USER/disabled/hash; sessions token_hash + user FK + expiry; rate_limit key,count,expiry |
| voices | UUID; unique provider/provider_voice_id; language/default_speed 0.5–2/enabled/metadata; không chứa model weights |
| novels, chapters | novel slug unique, genres/tags text[], rights/source/license/takedown; chapter number >0 unique per novel, status CHECK, approved_version_id/active_audio_id FK, audio_version |
| raw_chapters, chapter_versions | raw PK chapter_id với source/normalized/hash/language; version UUID, chapter FK, number unique per chapter, kind TRANSLATION/EDITED/APPROVED, text/actor/time |
| glossary_terms, novel_entities, chapter_summaries | glossary unique novel/source; entity unique novel/normalized_source với Vietnamese/aliases/rule/pronunciation/confidence/first-last chapter; summary PK chapter_id |
| prompts, prompt_versions, prompt_variables | prompt type unique/active_version; version body unique per prompt; variables PK prompt/name; migration 002 seed 7 loại prompt |
| pronunciation_rules | novel nullable để áp global; display/spoken/language/whole_word/case_sensitive/priority/enabled |
| audio_segments, audio_files | segment unique chapter/index; source/tts text, voice/provider, text/settings hash, generation_version, path, duration_ms ≥0; status CHECK PENDING/READY/FAILED; migration 003 thêm text_version_id FK. File unique chapter/version, duration_ms/bytes >0, format/path, QC enum/actor/time |
| jobs, job_logs | kind TRANSLATE/GENERATE_AUDIO/REGENERATE_SEGMENT/PREVIEW; payload/result JSONB; idempotency unique; attempts/max 1–10; progress 0–100; status/worker/token/lease/available/time; logs job FK/event/data |
| audit_logs, provider_cost_logs | actor/action/entity/data; provider/model/input-output tokens/cost numeric per job; costUsd adapter local=0 không đại diện tổng chi phí vận hành |
| playback_progress, listening_history | progress PK listener/novel, chapter FK, seconds/duration >0; history PK listener/chapter; khác public progress PK listener/chapter |
| follows, favorites, ratings | PK listener/novel; rating CHECK 1–5 có bảng nhưng chưa public API rating trong router local; không coi bảng = chức năng đã làm |

## 7. Yêu cầu phi chức năng định lượng đề xuất

Tất cả mục dưới đây là **TARGET — CHƯA ĐO / CHƯA CAM KẾT BƯỚC 3**. Các giới hạn có sẵn trong code không thay thế test tải, security scan hoặc thực nghiệm. Điều kiện đo phải ghi commit, URL/môi trường, browser/hardware, dataset, thời gian và log thô.

| ID | Target đề xuất | Cách nghiệm thu / điều kiện đo |
|---|---|---|
| NFR-01 Latency API | p95 catalog/detail ≤800 ms, lỗi HTTP 5xx <1% | 1000 request, 20 client đồng thời, 100 truyện/1000 chapter, staging warmed; tách cold start và RTT |
| NFR-02 Bắt đầu phát | p95 từ click tới `playing` ≤3 giây | 30 lần trên MP3 hợp lệ, mạng mô phỏng 10 Mbps/RTT 50 ms; log buffering/play errors |
| NFR-03 Đồng thời | 50 browser nghe trong 10 phút, media error <1% | Load test Range + progress 10s; file audio đủ dài; ghi traffic/cache và giới hạn hạ tầng |
| NFR-04 Toàn vẹn progress | Sai số restore ≤12 giây sau reload trong luồng bình thường | 30 lượt play/reload, đồng bộ online; đo vị trí thực trước và sau. Pagehide crash/offline báo riêng, không hứa mất dữ liệu bằng 0 |
| NFR-05 Bảo mật | 0 secret thật trong Git scan; 100% 20 ca trái quyền/origin/token bắt buộc bị chặn | Scan có tool/version/config; ca API auth/admin/collections/comments/media; mật khẩu/token không nằm output public |
| NFR-06 Responsive/accessibility | 0 tràn ngang ở 360/768/1440 px; 100% control cốt lõi thao tác được bằng keyboard; 0 lỗi serious/critical từ scanner đã chọn | Kiểm tra home/search/detail/player/account; ghi scanner/version và test focus thực, không chỉ screenshot |
| NFR-07 Khả dụng/khôi phục | Health probe thành công ≥99% trong 7 ngày; rollback bản lỗi ≤15 phút; restore backup ≤30 phút | Monitor có lịch và log; deploy version/backup/restore drill thật. `/api/health` có probe DB/schema/R2; không thay test phát media hoặc dữ liệu 7 ngày |
| NFR-08 Worker integrity local | 0 stale lease result commit trong 20 fault-injection case; 0 duplicate committed output khi 2 worker tranh 100 job | PostgreSQL thật, crash/reclaim/cancel/expired token; fixture chỉ nghiệm thu orchestration |
| NFR-09 Chất lượng/kỷ luật | Core line coverage ≥70%, tự động hóa ≥70% test case, CI cuối 100% pass, 0 Critical/Blocker mở | Coverage report đúng core paths; test inventory và bug tracker; không suy metric từ số file test |

## 8. Cách truy vết và quản lý thay đổi

Truy vết dùng chuỗi `Use case → AC → test case → run evidence → defect/commit`. Test mới phải chỉ rõ P hay L. Cần cùng người thật kiểm tra P-03/P-04/P-07/P-13, vì phép kiểm tra function đơn lẻ không chứng minh UI/route/session thực.

Thay đổi scope hoặc schema phải cập nhật SRS, [SDD](SDD.md), test plan và sổ tiến độ có lý do/ảnh hưởng/commit. Không hồi tố chữ ký, khảo sát, tuần có commit, review PR, số deploy hoặc AI bug đã sửa. Tài liệu này cung cấp AC cho 16 use case public và 8 use case local; không tuyên bố 100% chức năng đã nghiệm thu.
