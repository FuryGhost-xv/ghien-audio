# Ghiền Audio — Architecture & Implementation Plan

Ngày lập: 2026-09-29. Trạng thái: kế hoạch kiến trúc, không phải biên bản nghiệm thu. Kiểm tra local ban đầu: chỉ có `.git`, chưa có source, package manager hoặc framework. Kiểm tra GitHub sau đó tìm thấy remote private `FuryGhost-xv/ghien-audio`, nhánh `main` có Vite starter; giữ starter tại `legacy/vite-starter` và bảo toàn lịch sử khi đưa monorepo vào. Chọn stack bên dưới trước khi triển khai. Các kết quả chạy thực tế phải được ghi riêng; không đánh dấu một luồng hoàn tất chỉ vì đã có UI hoặc adapter giả lập.

## 1. Executive Summary

Ghiền Audio là nền tảng truyện audio: Discover → Play → Continue Listening → Next Chapter. Production chạy Import → Translate → Edit → TTS → QC → Publish. Triển khai một modular monolith Next.js và một worker local dùng chung domain, PostgreSQL và các interface provider. Mục tiêu đầu tiên là một chương có quyền sử dụng đi qua toàn bộ luồng thật.

Stack được chọn: Next.js App Router, React, TypeScript strict, CSS variables, npm workspaces; PostgreSQL qua `pg` và SQL migrations; worker Node.js; local LLM qua HTTP tương thích OpenAI, local TTS qua HTTP trả WAV; FFmpeg/ffprobe; local filesystem để phát triển, object storage S3-compatible cho public launch. Không mặc định có dịch vụ cloud đã được kết nối.

## 2. Product Scope

MVP consumer có trang chủ audio-first, tìm kiếm, chi tiết truyện, danh sách chương đã xuất bản, player giữ nguyên khi chuyển route, lưu tiến độ anonymous, thư viện/theo dõi/lịch sử tối giản. Home ưu tiên tiếp tục nghe, truyện mới cập nhật, audio mới, thịnh hành, nghe nhiều, hoàn thành và thể loại; chỉ hiển thị số liệu thực khi có dữ liệu.

Novel detail có cover, tên/alias, tác giả, ngôn ngữ nguồn, thể loại/tag, mô tả, trạng thái, voice, số chương và tổng thời lượng; lượt nghe, theo dõi và rating chỉ công bố khi hệ thống đo được. CTA là Nghe ngay hoặc Tiếp tục nghe. Production có đăng nhập admin, novel, import raw chapter, dịch, sửa/duyệt text, TTS Studio, preview, segment regeneration, QC, publish, jobs và audit. Text → Voice không cần chapter.

## 3. Non-goals

Chưa làm public text reader, native app, thu tiền/coins/subscription, social feed, ML recommendation, microservices, Redis/Kafka/Kubernetes, Elasticsearch, vector database hoặc multi-region DB. Public API không trả raw source hay toàn văn tiếng Việt. Auth consumer và đầy đủ giao diện quản lý permission có thể triển khai sau vertical slice; admin bắt buộc được bảo vệ ngay.

## 4. Zero-cost MVP Architecture

Development dùng máy đang có: web Node.js, PostgreSQL local, worker, model LLM/TTS đã được cấp phép và FFmpeg. Chi phí điện, phần cứng, sao lưu và công sức vận hành vẫn tồn tại.

Launch mục tiêu dùng Cloudflare Workers Free cho web sau kiểm tra adapter/runtime, Neon Free cho PostgreSQL, R2 Standard trong allowance cho final audio. Admin vẫn cùng app để tránh một deployment riêng. Local worker kết nối outbound tới DB/storage, không mở cổng model hay máy cá nhân ra Internet. Máy worker tắt chỉ dừng sản xuất; audio đã publish vẫn phục vụ trên cloud.

Web không dùng local filesystem ở bản cloud. S3-compatible adapter, authentication runtime, connection pooling, media Range và cache là điều kiện bắt buộc trước public launch. Free hosting là mục tiêu có điều kiện, không phải cam kết đã deploy hoặc miễn phí vĩnh viễn. Quota và các bẫy chi phí ở mục 20.

## 5. Upgrade Architecture

Mode 2 giữ nguyên domain và schema: nâng gói PostgreSQL/storage/Workers khi metric yêu cầu; thêm worker hoặc một máy thuê, trả phí AI/TTS theo job khi hiệu quả hơn local. Mỗi đề xuất trả phí có zero-cost alternative: giảm nhịp xuất bản, cắt cache/log retention, chạy theo lô trên máy hiện có và giới hạn catalog; đổi lại throughput/uptime giảm.

Mode 3 thay adapter queue bằng BullMQ/RabbitMQ/cloud queue, worker phân tán, search chuyên dụng, tracing, autoscaling và CDN mở rộng. Không đưa queue-specific API vào chapter domain. Job IDs, idempotency keys, version IDs và object keys giữ ổn định khi migrate.

## 6. System Diagram

```mermaid
flowchart LR
  L[Người nghe] --> W[Next.js web + public API]
  A[Admin / Editor] --> W
  W --> D[(PostgreSQL: metadata + jobs)]
  P[Local worker] -->|poll / claim / heartbeat| D
  P --> M[Local LLM HTTP]
  P --> T[Local TTS HTTP]
  P --> F[FFmpeg + ffprobe]
  F --> P
  P -->|versioned upload| S[Object storage / local dev storage]
  W -->|chỉ audio đã publish| S
  L -->|Range / CDN| S
```

## 7. Translation Pipeline

Validate language → normalize → entity/glossary retrieval → translate → review → style edit → terminology check → Vietnamese text version → human approval. Source locale nằm trên novel, không có bảng ChineseNovel/EnglishNovel. Prompt EN giữ tên theo rule; prompt ZH nhận style Hán Việt/tiên hiệp/kiếm hiệp/đô thị và xưng hô. Job chụp source hash, prompt version, model, glossary revision; sửa nguồn trong khi job chạy không được ghi đè text mới. Xem [production-pipeline.md](production-pipeline.md).

## 8. Novel Memory

Unified NovelEntity lưu source, normalized form, bản dịch, aliases, romanization, pronunciation, loại, confidence và chapter xuất hiện. Glossary term có rule ưu tiên và version. Context chỉ lấy chương hiện tại, term/entity liên quan, summary chương trước rồi một cửa sổ summary nhỏ theo token budget. Vector retrieval là tùy chọn sau khi đo được lỗi tìm context; chưa thêm pgvector.

## 9. TTS Pipeline

Text đã duyệt → normalize → đoạn/câu/hội thoại → pronunciation override → segment → preview hoặc generate segment → ghép WAV → loudness normalize → encode → kiểm tra metadata → staging upload → human QC → publish. Hash kết hợp text, voice, provider/model, settings, pronunciation revision và normalization version. Sửa một segment chỉ vô hiệu cache của segment đó; ghép lại final file là bước riêng.

## 10. Audio Architecture

TTS Studio desktop có text, segment list, settings và preview. Mobile vẫn đọc/sửa được nhưng không ưu tiên năng suất sản xuất. Worker giữ WAV tạm; final mặc định MP3 mono 48 kbps, kiểm chứng bằng nghe mẫu Việt. Một giờ ở 32/48/64 kbps khoảng 14.4/21.6/28.8 MB theo decimal, chưa tính metadata. 32 kbps tiết kiệm nhưng dễ mất phụ âm; 64 kbps dùng nếu kiểm tra nghe chứng minh cần.

Object key versioned: `novels/{novelId}/chapters/{chapterId}/audio/v{version}/chapter.mp3`; segment có ID/version riêng. File binary không nằm trong DB. Metadata lưu checksum, MIME, bytes, duration, loudness và QC status. Chỉ trả URL phát cho audio thuộc chapter PUBLISHED. Cache immutable theo version; thay bản xuất bản đổi pointer trong DB. Retention xóa WAV sau QC và hết cửa sổ sửa lỗi do operator chọn, không xóa nguồn khi chưa có bản final/backup hợp lệ.

## 11. Data Model

Các nhóm chính: identity/RBAC; novel/catalog/rights; chapter/raw/version/translation; prompt/memory; voice/pronunciation; jobs/leases/logs/cost; audio segment/file; progress/follows/favorites/history/rating. UUID, timestamps UTC, FK và unique constraints bảo vệ tính nhất quán. Production version bất biến sau khi được dùng tạo audio. Chi tiết và phân biệt bảng MVP/bảng mở rộng trong [data-model.md](data-model.md).

## 12. Job Model

PostgreSQL queue dùng claim transaction `FOR UPDATE SKIP LOCKED`, lease timeout, heartbeat và fencing token. Không giữ transaction mở trong lúc gọi LLM/TTS. Unique idempotency key ngăn enqueue trùng; completion kiểm tra claim token/version trước commit. Retry có exponential backoff+jitter, max attempts, typed errors, cancellation và reclaim lease cũ. Distributed processing chỉ bảo đảm một kết quả hợp lệ được commit; provider call có thể lặp sau crash, vì vậy cache và provider idempotency cần thiết. Không hứa exactly-once execution.

Worker poll chủ động trong phiên production rồi tăng thời gian nghỉ/tắt khi rỗng để không giữ Neon compute luôn thức. Public request không chờ job. Jobs UI có status, attempt, heartbeat, progress và lỗi đã lọc secrets.

## 13. State Machines

Chapter: IMPORTED → CLEANED → TRANSLATION_QUEUED → TRANSLATING → TRANSLATED → REVIEWING → EDITING → TEXT_APPROVED → TTS_QUEUED → GENERATING_AUDIO → AUDIO_READY → AUDIO_REVIEW → READY_TO_PUBLISH → PUBLISHED. Có FAILED và đường retry trở lại bước hợp lệ; không cho tùy ý set status. Các bước review/style có thể thực hiện cùng một phiên editor nhưng lưu sự kiện riêng khi triển khai đầy đủ.

Job: QUEUED → CLAIMED → PROCESSING → UPLOADING → COMPLETED; PROCESSING/UPLOADING → RETRY_WAIT → QUEUED; quá attempts → FAILED; cancellation → CANCELLED. Dịch không cần UPLOADING. Audio segment: PENDING → GENERATING → READY hoặc FAILED/STALE. Sửa approved text phải tạo revision và yêu cầu duyệt lại trước khi publish bản audio mới.

## 14. Frontend Architecture

App Router server components lấy dữ liệu public; root client PlayerProvider chứa duy nhất một `<audio>` và không gắn key theo pathname. Client navigation giữ playback. Player có pause/seek/prev/next/autonext/speed/volume/sleep timer; mini player mobile và full player dùng chung state. Lưu progress theo nhịp có debounce, pause, chapter change và visibility/page exit; retry offline có local copy. Duration lấy media thực, không nhận client duration như nguồn sự thật.

Dark-first tokens từ brand prompt; màu nằm trong CSS variables. Sidebar desktop, bottom nav mobile, focus visible, label cho control, keyboard, reduced motion và contrast. Không tự phát audio trước hành động người dùng. SSR metadata chỉ chứa public catalog; layout dành chỗ cho player để không che nội dung.

## 15. Admin Architecture

Admin nằm trong `apps/web/app/admin`, dùng cùng services và schema, chưa tách app. Chapter Studio nối raw/source, bản dịch, final edit, glossary, voice, segments và QC. Mỗi hành động mutation kiểm tra session/role, schema, quyền trên entity và expected revision phía server. Dashboard/journal ban đầu đủ để tìm job lỗi; quản lý Prompt, Voice, Glossary, Entities, Settings và Audit mở rộng theo năng lực đã có backend. Không dùng nút giả báo thành công cho module chưa triển khai.

## 16. Provider Abstractions

LLM: `generate`, `structuredOutput`, `estimateCost`, `healthCheck`. TTS: `generateSegment`, `getVoices`, `estimateCost`, `healthCheck`. Storage: `upload`, `delete`, `getPublicUrl`, `getSignedUrl`. Queue: enqueue/claim/heartbeat/complete/retry/cancel. Cấu hình tập trung chọn adapter, không branch provider trong UI/domain.

MVP chỉ local LLM/TTS. `PAID_AI_ENABLED=false`, `PAID_TTS_ENABLED=false` phải chặn ngay factory/cost policy. Local không đồng nghĩa miễn phí về giấy phép; runtime, weights và voice license cần phù hợp nội dung thương mại. Chưa có cloud provider thật thì UI không được quảng cáo là đã hỗ trợ. Sau này thêm OpenAI/Gemini/Anthropic/OpenRouter và các TTS cloud bằng adapter riêng với budget reservation trước request.

Local HTTP endpoint không tự chứng minh inference local: Ollama có thể dùng cloud model qua local server sau đăng nhập. Default loopback và model allowlist phải chặn cloud routing; operator không cấu hình local gateway forward sang paid service khi guard tắt. [Ollama OpenAI compatibility](https://docs.ollama.com/api/openai-compatibility) — kiểm tra 2026-09-29.

## 17. Security

Bootstrap admin bằng credentials ngoài Git; password hash có salt và KDF thích hợp, không lưu plaintext. Session cookie HttpOnly, SameSite, Secure trên HTTPS, expiry/revocation; throttle login. RBAC ADMIN/EDITOR/USER ở service boundary, chưa cung cấp public signup trong slice đầu. Mutation kiểm tra Origin/CSRF strategy, không mutate bằng GET; request schema và giới hạn payload ở tất cả endpoints.

SQL có parameters, raw text hiển thị escaped, không `dangerouslySetInnerHTML`. Media path phải resolve trong storage root, hỗ trợ Range an toàn và không lộ file tùy ý. LLM source là dữ liệu không tin cậy, không cho model chạy tool/shell. URL provider được cấu hình bởi operator, không lấy tùy ý từ public input. Secret không có `NEXT_PUBLIC_`, không log prompt/raw text/token/key. Audit người thực hiện + entity + action + revision. Rate limit cần shared store trước khi scale nhiều instance; in-memory chỉ là bảo vệ local.

## 18. Content Rights

Novel phải lưu source, rights status, license type, attribution, bằng chứng/notes và takedown status. Publish bị chặn nếu chưa có quyền được operator xác nhận hoặc đang takedown. Demo dùng văn bản tự tạo có quyền dùng. Không scrape mặc định, bypass paywall/DRM/auth/anti-bot. Quyền dịch, tạo giọng và phát hành là các phạm vi phải được kiểm tra riêng; quyền đọc nguồn không tự tạo quyền phân phối. Takedown gỡ catalog/audio public, purge CDN cần thiết và lưu audit; giữ bằng chứng nội bộ theo chính sách retention.

## 19. Deployment

Node.js local là baseline triển khai đầu tiên. Public target là Cloudflare Workers với kiểm tra compatibility thật; tài liệu Cloudflare hiện khuyến nghị vinext beta, OpenNext còn là đường tương thích cần cấu hình thủ công. Chưa chọn đổi runtime của code domain chỉ vì hosting. Trước launch phải build/preview trong workerd và đo login, query, SSR, media URL, session và cache. [Cloudflare Next.js](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/), [OpenNext guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/) — kiểm tra 2026-09-29.

Nếu vượt CPU Free, zero-cost alternative là public catalog export tĩnh + API nhẹ đã kiểm tra, admin local và publish-triggered rebuild; trade-off là ít dynamic SSR và phải thêm publication manifest. Phương án low-cost là Node hosting hoặc Workers Paid; phải nêu chi phí trước kích hoạt. Local disk adapter không dùng trên cloud; phải hoàn thành R2/S3 adapter, private staging, signed preview và public published assets. GitHub chứa source/CI, không chứa `.env`, DB dump, model weights hoặc generated audio. Migrations chạy có backup và khóa single runner; rollback app độc lập với rollback schema.

## 20. Cost Model

Quota được kiểm tra từ nguồn chính thức ngày 2026-09-29; xem lại dashboard trước launch vì plan có thể đổi. Không cộng quota nhiều account/project để lách giới hạn.

| Dịch vụ | Allowance được xác minh | Giới hạn đáng chú ý / hướng thay thế |
|---|---|---|
| Workers Free | 100,000 requests/ngày; 10 ms CPU/request; 128 MB memory | SSR/auth nặng có thể không phù hợp; benchmark trước. Workers Paid có minimum $5/tháng. Zero-cost alternative: static catalog + API nhỏ hoặc local validation. |
| Neon Free | 100 CU-hours/project/tháng; 0.5 GB/project; 5 GB public network transfer/project/tháng | Hết CU-hours/network có thể suspend compute tới kỳ tiếp; idle 5 phút scale-to-zero. Poll liên tục tốn compute; worker chạy theo phiên. Zero-cost alternative: PostgreSQL local, đổi lại public availability phụ thuộc máy. |
| R2 Standard | 10 GB-month, 1M Class A và 10M Class B operations/tháng; egress Internet không thu phí | Overage vẫn tính tiền; allowance không áp dụng Infrequent Access. Local storage là alternative cho development, không tương đương public CDN. |

Nguồn: [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Neon official Free plan FAQ](https://github.com/neondatabase/website/blob/main/content/faqs/free-plan-limits-and-quotas.md), [R2 pricing](https://developers.cloudflare.com/r2/pricing/). Trang pricing Neon trực tiếp không đọc được bằng công cụ ở lần kiểm tra này; số liệu lấy từ repository tài liệu chính thức, không từ blog cũ có quota khác.

R2 public production dùng custom domain; `r2.dev` dành cho development và bị rate limit. Không dùng nó như CDN production. [R2 public buckets](https://developers.cloudflare.com/r2/buckets/public-buckets/).

Đây là ứng dụng có định hướng thương mại: ưu tiên sản phẩm developer có terms phù hợp, không mặc định mọi gói hobby cho phép thương mại. Việc chọn Cloudflare/Neon/R2 cần operator kiểm tra agreement và account eligibility tại thời điểm đăng ký; tài liệu quota không là kết luận pháp lý hay SLA. [Cloudflare agreement](https://www.cloudflare.com/terms/).

Ước tính dung lượng final: giờ catalog × bitrate kbps × 3600 / 8 / 1,000,000 = GB decimal. 100 giờ ở 48 kbps khoảng 2.16 GB, chưa gồm versions, covers, preview và staging. Băng thông = giờ nghe × MB/giờ; số request còn phụ thuộc seek/Range/cache. DB budget gồm text versions, logs, indexes và backup. Budget cảnh báo không phải hard cap; R2 overage có thể phát sinh. Paid adapters sau này phải reserve budget atomically, reconcile actual usage, và fail closed khi budget/price không xác định.

## 21. Upgrade Triggers

| Metric / cách tính | Threshold lấy từ đâu | Hành động / zero-cost alternative |
|---|---|---|
| DB bytes và CU-hours dự báo cuối kỳ = usage/ngày đã qua × ngày kỳ | Quota live của plan trừ phần dự phòng bằng tăng trưởng trong thời gian cần migrate | Archive logs, giảm poll; sau đó nâng DB hoặc pg_dump/restore sang PG khác |
| R2 GB-month và Class A/B dự báo | Allowance/pricing dashboard trừ headroom cho một release và rollback | Xóa staging hết hạn, cache CDN; nếu vẫn vượt thì giảm catalog hoặc duyệt ngân sách |
| p95 CPU/request, request count/ngày | Workers plan limits và tỉ lệ lỗi chấp nhận của launch | Cache/static hóa; nếu không đạt dùng Paid/Node |
| Queue wait = claimed_at-created_at; backlog hours = sum estimated generation time / worker capacity | Lịch xuất bản và SLA production do operator chọn sau benchmark thật | Batch ban đêm, giảm cadence; sau đó thêm worker/queue adapter |
| TTS real-time factor = generation seconds / audio seconds | Khả năng xuất bản audio-hours mỗi ngày và giờ máy rảnh | Chọn model nhỏ/cache; sau đó hardware hoặc paid TTS |
| Search p95 latency và slow-query plans | UX latency budget được đo và thống nhất trước launch | Index/FTS/pg_trgm; chỉ thêm search service nếu vẫn không đạt |
| Chi phí/audio hour = điện + khấu hao phân bổ + thời gian vận hành + API | Giá nhà cung cấp hiện tại và giá trị thời gian operator | Chỉ bật paid nếu chất lượng/chi phí tốt hơn và có budget |
| Concurrent plays, media errors, CDN hit ratio | Error budget playback và giới hạn provider live | Cache/Range/encode tuning; scale delivery khi có bằng chứng |

Không dùng một mức phần trăm tùy ý để coi mọi tài nguyên đã cần nâng cấp. Headroom phải dựa trên tăng trưởng, thời gian migration và nguy cơ gián đoạn của tài nguyên đó.

## 22. Risks

Các rủi ro cần chứng minh bằng thử nghiệm: chất lượng dịch/xưng hô, phát âm tiếng Việt và voice license, model/hardware thực tế, worker offline/crash giữa upload/commit, cạnh tranh edit/job, free compute bị poll đánh thức, auth/SSR vượt Workers Free, object storage tính overage, backup không restore được, browser chặn autoplay và anonymous progress mất khi xóa storage. Không coi mock audio hoặc dịch echo là vertical slice thật.

Giảm rủi ro bằng revision/fencing, cache segment, human approval, local health checks, test hai ngôn ngữ, restart drill, quota monitoring và dùng nội dung có quyền rõ ràng. Missing model/database/account phải báo cụ thể trong biên bản test.

## 23. Repository Structure

```text
apps/web/             # Next.js consumer + admin + route handlers
apps/worker/          # polling, adapters local, FFmpeg orchestration
packages/core/        # validation, env, state, providers, TTS/text logic
packages/database/    # PostgreSQL queries, migrations, seeds
prompts/              # editable, versioned prompt assets
docs/architecture/   # plan, data, pipeline, ADR decisions
docs/runbooks/        # local operation, deployment, verification
.github/workflows/   # CI checks, deployment only when configured
```

Chỉ tách thêm package khi ownership hoặc build boundary thực sự cần. Prompt assets là dữ liệu versioned, không phải string hard-code trong service.

## 24. 30 First Tasks

Đúng 30 task theo dependency, mỗi task có objective, files, DB/backend/frontend, tests và acceptance, được ghi tại [mvp-plan.md](mvp-plan.md). Task 30 là nghiệm thu luồng thật và launch readiness, không tự đánh dấu done nếu chỉ có test doubles. Checklist launch nằm cuối plan. Các ADR so sánh lựa chọn nằm ở [decisions.md](decisions.md).
