# Coding convention và quản lý nợ kỹ thuật

Ngày 13/10/2026; phục vụ TC2.4. Áp dụng cùng [SRS](SRS.md) và [SDD](SDD.md). `P:` là public checkout `C:/Users/phuc/Documents/ChatGPT/ghiền audio/work/ghien-audio-site`; `L:` là local monorepo `C:/Users/phuc/Documents/ChatGPT/ghiền audio`. Đây là chuẩn áp dụng cho thay đổi tiếp theo và danh mục việc còn thiếu; không tự xác nhận toàn bộ mã đã tuân thủ hoặc đạt Mức 5.

## 1. Chuẩn mã nguồn công bố

| Lĩnh vực | Convention bắt buộc khi thay đổi | Cơ sở/kiểm tra |
|---|---|---|
| TypeScript | Giữ `strict:true`; public DTO có type riêng; external input là `unknown`, parse bằng Zod trước dùng; tránh cast để bỏ validation | P/L `tsconfig.json`; typecheck trong CI |
| Tên | React component/type PascalCase; biến/hàm camelCase; hằng cấu hình UPPER_SNAKE_CASE khi toàn cục; SQL snake_case; tên mô tả nghiệp vụ | `Novel`, `Chapter`, `listenerIdentity`, `audio_key` trong code hiện có |
| Định dạng | Code mới chia dòng và block rõ; indentation 2 spaces, semicolon; không nối nhiều mutation/SQL/error branch trên một dòng dài; formatter thay đổi chỉ file liên quan | Code cũ có nhiều dòng nén; không đánh dấu đã format toàn repo |
| Ranh giới | UI gọi API, không chứa secrets hoặc SQL; route parse request/auth/dispatch; service giữ business rules; storage/media tách byte stream khỏi metadata | P `components/`, `lib/`, `db/`; L `apps/`, `packages/` |
| Truy vấn | Prepared parameters cho dữ liệu; dynamic SQL chỉ từ enum/whitelist hoặc placeholder tự sinh; không interpolate input title/body/query thành SQL | P `db.prepare().bind()`; L parameter `$1...` |
| Mutation | Không mutate bằng GET; kiểm tra method, Origin, session/role, ownership, schema và revision/lease phù hợp; batch/transaction cho state và audit | P `requireSameOrigin/requireAdmin`, D1 batch; L `transaction/ownedJob` |
| Lỗi | Typed domain/HTTP error cho lỗi có thể dự đoán; public message tiếng Việt rõ; log code/event có ngữ cảnh an toàn; không trả stack, secret, raw text hoặc token | P `AuthError/CollectionError/HttpError`; L `DomainError` |
| Async | Await mutation cần bảo đảm; mọi background promise có catch; timeout/abort khi gọi provider; tránh giữ transaction trong inference dài | P mail `after`; L HTTP timeouts và worker signal |
| Secret/config | Chỉ env server; `.env.example` chứa placeholder; không đưa secret vào `NEXT_PUBLIC_`, prompt/log/fixture/report; scan working tree và history khi nộp | P `.env.example`, `catalog-store.ts`; L `packages/core/src/config.ts` |
| Binary/path | Không commit model/audio/dump thật; resolve key trong root; giới hạn byte bằng stream, không tin Content-Length một mình; MIME/header/probe phù hợp | P profile/admin audio; L `safeStoragePath`, FFmpeg argv |
| UI | Text user render escaped; control có label/focus/disabled đúng; state loading/empty/error; ưu tiên CSS tokens; giữ `<audio>` trong provider gốc | P/L player và shell; accessibility QA theo NFR-06 |
| Dữ liệu/version | UTC timestamps, UUID identity, FK/unique constraints; không ghi đè approved text/provenance; key/version mới cho audio thay đổi; không gọi random key là checksum | P schema, admin revision; L chapter_versions/text_version_id/audio version |
| Dependency | Dùng lockfile và installer đã cấu hình; nâng phiên bản kèm build/test/compatibility evidence; ghi license của vendored code/weights/voice | P `package.json`, UI registry notes; L workspace packages |
| Tài liệu | Mỗi thay đổi nghiệp vụ cập nhật AC/diagram/test; phân biệt P/L, code/test/staging/prod; metric phải dẫn run artifact và điều kiện đo | SRS/SDD và hồ sơ rubric |

## 2. Phân tích tĩnh và review

P dùng ESLint Next core-web-vitals + TypeScript. Hiện `components/*` tắt `react-hooks/set-state-in-effect`, `react-hooks/refs`, `@next/next/no-img-element`. Vendored `components/ui/**` và `hooks/use-mobile.ts` còn ngoại lệ unused-vars/purity/effect. L cũng có ngoại lệ hooks/img và unused-vars warning. “0 lint errors” dưới cấu hình này không đồng nghĩa không có warning hoặc không có rủi ro hooks; report phải ghi command, config, scopes và danh sách bỏ qua.

Trước merge, reviewer kiểm tra AC liên quan, ownership/role phía server, stale revision/lease, validation, timeout/byte bound, SQL, logs và regression. Những thay đổi do AI hỗ trợ phải có người giải thích được đường đi dữ liệu và tradeoff; ghi nhật ký tool, prompt, file được sinh/sửa, kiểm chứng và commit. Không tự kê 5 lỗi AI nếu chưa tìm/sửa và có bằng chứng.

Git: dùng nhánh `codex/<mô-tả>` hoặc convention của nhóm, commit mô tả ý định, PR có diff/AC/validation/limitations. Mục tiêu rubric ≥90% thay đổi qua PR có review và ≥90% tuần có commit phải tính từ lịch sử **thật**, không tạo commit nhân tạo hay hồi tố tiến độ. Cần bảng phân công có danh tính sinh viên/người review; chưa có bảng được phê duyệt trong tài liệu này.

## 3. Danh mục nợ kỹ thuật

Mức ưu tiên dưới đây là ưu tiên xử lý đề xuất, không phải danh sách bug đã tái hiện. Owner ghi theo vai trò để phân công; trạng thái **OPEN/CHƯA NGHIỆM THU** nếu chưa có commit và run evidence. Hạn tính theo mốc nghiệm thu, không tự đặt ngày học kỳ.

| ID | Nợ/hạn chế đã thấy | Evidence code | Ưu tiên, owner | Kế hoạch đóng và acceptance |
|---|---|---|---|---|
| TD-01 | Hai schema P/L và key audio khác nhau; không có bằng chứng end-to-end local publish → public sync | P API sync; L `apps/worker/src/runner.ts`, `packages/storage/src/index.ts` | P1, tích hợp backend | Tài liệu mapper/schema + uploader có retry; dùng nội dung có quyền, upload rồi sync, xác minh audio public/hash/version và preserve cloud chapter; trước cam kết production AI |
| TD-02 | Search lọc sau LIMIT 200; sort recent ở search giữ rowid, có thể bỏ sót truyện cũ hoặc sai thứ tự cập nhật | P API catalog, `features/catalog/components/search.tsx`; catalog/all dùng updatedAt | P1, catalog | Đưa query/filter/sort/pagination vào SQL có index; test dataset >200 và alias tiếng Việt, late metadata update; trước UAT catalog lớn |
| TD-03 | Home manual/priority đều biến IDs thành Set rồi sort updatedAt; manual không giữ thứ tự IDs | P `features/catalog/domain/home-recent.ts:selectRecent` | P2, catalog/UI | Chốt nghiệp vụ manual với người dùng, đổi selector nếu cần; test thứ tự/cấu hình rỗng/truyện ẩn; trước UAT quản trị trang chủ |
| TD-04 | D1 cloud không có rights/takedown/QC provenance tương đương local; sync/admin publish dựa key/status | P schema/API sync/admin-chapters; L `production.ts:publish` | P1, nội dung/backend | Chốt policy; thêm rights + audit/provenance và enforce mọi đường publish/media; test không quyền/takedown/late sync; trước mở sản xuất nội dung thật |
| TD-05 | Duration chapter cloud mới do admin browser gửi; header MP3 không xác minh decode/full duration | P `features/admin/server/admin-chapters.ts:uploadChapterAudio/chapterManagement` | P2, media | Probe ở môi trường xử lý phù hợp, xác minh metadata server trước publish; malformed MP3/duration fake bị chặn; trước UAT nội dung nhập ngoài |
| TD-06 | Metadata listeningCount/followers được sync, không có trigger cập nhật sau public progress/library | P API `sync`, `progress`, `library`, `rankings` | P2, analytics | Công bố định nghĩa; chọn tính real-time/batch/cached; kiểm tra tăng/giảm/unique guest/account; ranking vẫn ghi distinct listener; trước dùng KPI thực nghiệm |
| TD-07 | R2 orphan sau upload không lưu/changing cover/avatar/audio chưa có sweep retention được chứng minh | P `community.ts`, `admin-chapters.ts`, API upload; L runner upload-before-complete | P2, vận hành | Reconciliation có grace period + dry run + refs, không xóa media published; fault injection upload/commit thất bại và phục hồi; trước catalog lớn |
| TD-08 | Catalog/route catch-all dài, SQL/validation/dispatch cùng tệp, code nhiều dòng nén | P `app/api/[...path]/route.ts`; L router/production/jobs | P2, backend | Tách route group/service/schema có cùng behavior; regression trước/sau; format file liên quan; không rewrite toàn repo một PR |
| TD-09 | Model/voice/runtime thực và inference EN/ZH chưa có biên bản nghiệm thu | L `providers.ts`, runbook và README | P1, production operator | Ghi model/version/voice/license/hardware/FFmpeg; chạy EN+ZH, nghe trọn chapter, QC, route/progress, crash/stale/segment tests; fixture chỉ chứng minh orchestration |
| TD-10 | Worker hiện poll cố định, retry không jitter, một số kế hoạch adapter/error taxonomy chưa triển khai đầy đủ | L `apps/worker/src/index.ts`; core retryDelayMs; `docs/architecture/overview.md` | P2, worker | Idle backoff/dừng phiên, typed retry policy+jitter nếu cần; đo queue/CPU/DB calls và test cancellation; trước vận hành liên tục |
| TD-11 | PUBLISHED local không có transition chỉnh/republish trong state map; phạm vi versioned republish cần chốt | L `packages/core/src/state.ts`; `production.ts` | P2, production backend | Chốt bất biến và quyền republish, thêm workflow revision + QC bản mới và rollback pointer; cũ vẫn phát đến commit mới; trước công bố republish hỗ trợ |
| TD-12 | Nhiều NFR và metric rubric chưa có measurement/review history/real user evidence | SRS §7; rubric hồ sơ 1–12 | P1, QA/nhóm sinh viên | Thực hiện benchmark/UAT/coverage/scan/CI/deploy history và khảo sát; dùng report đúng commit/nguồn log; trước bảo vệ; không suy PASS từ docs |
| TD-13 | Backup restore, centralized log/alert, revoke media đã ký/takedown purge chưa có biên bản drill | P hosting/R2; L S3 media redirect TTL 3600 | P1, vận hành | Restore backup staging có dữ liệu, probe media/DB, alert test và rollback drill; đo RTO/RPO; xử lý TTL/purge và ghi giới hạn thực |
| TD-14 | CI cũ local có verify; public starter không tự chứng minh CD đầy đủ, Docker đóng gói/Cloudflare staging cần cấu hình riêng | L `.github/workflows/ci.yml`; P starter package/scripts | P1, CI/CD | CI ≥6 chặng có reports/artifact và CD staging khi credentials được cấp; chỉ ghi deploy đã chạy khi có log. Docker emulator không chứng minh production Docker |
| TD-15 | Auth email chưa có email verification/2FA; session/account security cần chốt phù hợp scope | P `features/accounts/server/auth.ts`, D1 users/session | P2, auth | Chốt requirement thực; nếu thêm verification/2FA thì migration/token expiry/replay/throttle/UAT; chưa quảng cáo đã hỗ trợ |

Health readiness đã cải tiến bằng `server/health.ts` và test U-HEALTH/A-STATUS; SRS P-16/SDD đã cập nhật. Xem VERIFICATION cho lint0/0, duplication0,35%, coverage97,78%, scansecret0 và productionaudit0 đã đo. Nợ monitoring/alert/drill/CD/người thật vẫn chưa đóng; dependency dev còn22 advisory được ghi ở DEFECTS.

## 4. Chỉ số chất lượng cần đo

| Metric | Mục tiêu theo rubric Mức 5 | Evidence bắt buộc và trạng thái ban đầu |
|---|---|---|
| Lint | 0 lỗi còn tồn | Full linter report + config/exclusions; chưa kết luận trong tài liệu này |
| Static critical/blocker | 0 | Analyzer/version/rulepack/report; ESLint pass không thay severity report của công cụ khác |
| Duplication | ≤3% | Tool report và scope; chưa đo, không ước lượng bằng cảm nhận |
| Secrets | 0 secret thật | Scanner working tree + full Git history; findings triage và revoke evidence nếu có; placeholder không là deployment secret |
| Commit weeks | ≥90% tuần kỳ đồ án có commit | Ngày bắt đầu/kết thúc đã đăng ký + Git log; chưa có denominator phê duyệt |
| Reviewed PR | ≥90% thay đổi qua PR có review | PR history, denominator và cách tính; chưa có report |
| Core coverage | ≥70% line coverage | Source/include scopes + raw coverage + HTML/LCOV; Vitest fixture và public code đo riêng |
| Critical/Blocker defects | 0 mở tại bảo vệ | Bug tracker, reproduction/commit/regression/run; open tech debt không tự đổi thành closed defect |

Người tiếp nhận bắt đầu bằng README của đúng scope, `.env.example`, SDD deployment và runbook; kiểm tra Node/runtime/DB/bindings/model/voice theo môi trường. Không chạy installer/build/public deploy của scope P từ root L. Không copy `.env`, `.wrangler` state, model/audio hoặc logs nhạy cảm vào hồ sơ minh chứng.
