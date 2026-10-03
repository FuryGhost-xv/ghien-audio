# MVP plan — 30 implementation tasks

Kế hoạch ngày 2026-09-29; cập nhật trạng thái ngày 2026-10-01. Đây là danh sách việc theo dependency, không phải tuyên bố tất cả đã hoàn thành. Mỗi task chỉ đánh dấu done khi acceptance có bằng chứng. Kiểm tra local ban đầu thấy chỉ `.git`; sau đó phát hiện remote GitHub `FuryGhost-xv/ghien-audio` có Vite starter, cần bảo toàn dưới `legacy/vite-starter` trước scaffold Next.


Trạng thái: LOCAL_VERIFIED = phạm vi local đã có bằng chứng; VERIFIED_FIXTURE = orchestration dùng provider/media fixture; PARTIAL = đã có code nhưng acceptance còn thiếu; BLOCKED = cần prerequisite bên ngoài. Không suy ra mọi yêu cầu đã hoàn tất từ các nhãn này. Lượt đã chạy: 27 Vitest, 4 Playwright, typecheck/lint/Node build PASS; lượt xác nhận cuối ngày 2026-10-01 đã PASS. Xem [verification](../runbooks/verification.md). Task 30 cần [model/voice local thực](../runbooks/local-ai-setup.md).

## T01 — Foundation và preservation

- **ID:** T01
- **Title:** Foundation và preservation
- **Objective:** Kiểm tra local/remote, giữ nguyên Vite starter trước scaffold
- **Dependencies:** Không
- **Files/modules affected:** root; legacy/vite-starter; docs/architecture
- **Database work:** Không
- **Backend work:** Chọn Next Node baseline, npm workspaces
- **Frontend work:** Chưa đổi consumer
- **Test requirements:** So sánh file remote/local, kiểm tra starter lưu đủ
- **Acceptance criteria:** Không mất code cũ; stack và plan đã lưu trước code
- **Status:** LOCAL_VERIFIED — Kiểm tra local/remote và lưu architecture trước implementation; Vite starter được bảo toàn trong bản Git chuẩn bị đồng bộ.

## T02 — Workspace TypeScript và CI

- **ID:** T02
- **Title:** Workspace TypeScript và CI
- **Objective:** Một lệnh kiểm tra toàn monorepo
- **Dependencies:** T01
- **Files/modules affected:** package.json; tsconfig; .github/workflows
- **Database work:** Không
- **Backend work:** Scripts build/typecheck/test/lint, env validation tập trung
- **Frontend work:** Next App Router skeleton
- **Test requirements:** Typecheck strict, lint, build sạch
- **Acceptance criteria:** Web và worker import packages nội bộ; secrets bị ignore
- **Status:** LOCAL_VERIFIED — Workspace strict, typecheck/lint/build đã PASS; CI workflow đã có, chưa xác nhận GitHub Actions run.

## T03 — PostgreSQL migrations

- **ID:** T03
- **Title:** PostgreSQL migrations
- **Objective:** Schema nền tảng có FK và migration history
- **Dependencies:** T02
- **Files/modules affected:** packages/database; migrations
- **Database work:** novels, chapters, versions, jobs, users, sessions, audio
- **Backend work:** pg pool, query parameters, migrate runner
- **Frontend work:** Không
- **Test requirements:** Migrate DB sạch và rerun; rollback transaction lỗi
- **Acceptance criteria:** Migration idempotent theo version, DB errors có context an toàn
- **Status:** LOCAL_VERIFIED — Migrations chạy qua PGlite và PostgreSQL thật; rerun migration được test.

## T04 — Admin bootstrap và sessions

- **ID:** T04
- **Title:** Admin bootstrap và sessions
- **Objective:** Đăng nhập thật, không password mặc định
- **Dependencies:** T03
- **Files/modules affected:** database/auth; web/auth routes; login
- **Database work:** users/sessions; expiry/revoke indices
- **Backend work:** KDF salted hash, cookie, expiry, rate-limit
- **Frontend work:** Login/logout, lỗi an toàn
- **Test requirements:** Sai/đúng password, expired/revoked session
- **Acceptance criteria:** Chưa đăng nhập không truy cập admin APIs
- **Status:** PARTIAL — Bootstrap/session/login đã triển khai và login E2E đạt; chưa nghiệm thu toàn bộ expiry/revocation/browser matrix.

## T05 — Mutation security và audit

- **ID:** T05
- **Title:** Mutation security và audit
- **Objective:** Bảo vệ mọi thao tác production
- **Dependencies:** T04
- **Files/modules affected:** core/validation; web/api; database/audit
- **Database work:** audit_logs
- **Backend work:** Origin/CSRF, RBAC, input/body limits
- **Frontend work:** Form errors accessible
- **Test requirements:** Cross-origin mutation và role sai bị chặn
- **Acceptance criteria:** Mutation quan trọng ghi actor/entity/revision; không log secrets
- **Status:** PARTIAL — Origin/CSRF, staff auth, schema validation và audit đã có; E2E kiểm tra một số boundary, chưa security audit toàn diện.

## T06 — Novel domain và rights

- **ID:** T06
- **Title:** Novel domain và rights
- **Objective:** Tạo novel en/zh có metadata và quyền
- **Dependencies:** T05
- **Files/modules affected:** database/novels; web/admin/novels
- **Database work:** novels: source_language, rules, rights, takedown
- **Backend work:** Create/update/list theo schema
- **Frontend work:** Form novel, voice/source fields, quyền
- **Test requirements:** Validation en/zh, duplicate slug, unauthorized
- **Acceptance criteria:** Novel lưu được; quyền chưa rõ chưa được publish
- **Status:** LOCAL_VERIFIED — Novel metadata, source language, rights schema và rights gate được test; dataset giọng/dịch thật còn ở T30.

## T07 — Chapter import và snapshots

- **ID:** T07
- **Title:** Chapter import và snapshots
- **Objective:** Nhập raw text có quyền và version/hash
- **Dependencies:** T06
- **Files/modules affected:** database/chapters; web/admin/chapters
- **Database work:** chapters/raw_chapters/chapter_versions
- **Backend work:** Normalize, size limit, revision checks
- **Frontend work:** Import source và xem raw private
- **Test requirements:** Duplicate chapter number, empty/oversize source
- **Acceptance criteria:** Raw được lưu bất biến; public không lấy được text
- **Status:** LOCAL_VERIFIED — Import raw/hash, private source và public text exclusion được test trong DB/API fixture pipeline.

## T08 — State machines

- **ID:** T08
- **Title:** State machines
- **Objective:** Mọi transition có invariant và lỗi có kiểu
- **Dependencies:** T07
- **Files/modules affected:** core/states; database/services
- **Database work:** CHECK/status fields và revision
- **Backend work:** Transition API theo expected state/revision
- **Frontend work:** Status/action availability
- **Test requirements:** Illegal transitions, concurrent stale revision
- **Acceptance criteria:** Không approve/publish sai thứ tự bằng API trực tiếp
- **Status:** LOCAL_VERIFIED — State transitions và stale audio sau text reapproval có regression tests; published chapter không cho chỉnh trực tiếp.

## T09 — Queue enqueue và deduplication

- **ID:** T09
- **Title:** Queue enqueue và deduplication
- **Objective:** Ghi job bền cùng domain event
- **Dependencies:** T08
- **Files/modules affected:** database/jobs; core/job contracts
- **Database work:** jobs idempotency unique; eligible index
- **Backend work:** Transactional enqueue; run_after/attempts
- **Frontend work:** Queued feedback
- **Test requirements:** Hai enqueue cùng key chỉ có một job
- **Acceptance criteria:** Worker offline không mất yêu cầu
- **Status:** LOCAL_VERIFIED — Atomic enqueue, idempotency request key và unique active chapter job được test.

## T10 — Worker lease và recovery

- **ID:** T10
- **Title:** Worker lease và recovery
- **Objective:** Xử lý an toàn khi crash/concurrency
- **Dependencies:** T09
- **Files/modules affected:** apps/worker; database/jobs
- **Database work:** lease/heartbeat/claim_token; job_logs
- **Backend work:** SKIP LOCKED, fenced completion, retry+jitter/cancel
- **Frontend work:** Jobs status/error/progress cơ bản
- **Test requirements:** Hai workers, stale token, reclaim, max attempts
- **Acceptance criteria:** Chỉ claim owner hiện tại commit; crash có thể retry
- **Status:** PARTIAL — Real PostgreSQL competing sessions, stale lease/completion/cancel đạt; chưa crash drill worker và recovery checkpoint đầy đủ.

## T11 — Prompts và local LLM adapter

- **ID:** T11
- **Title:** Prompts và local LLM adapter
- **Objective:** Provider-neutral dịch tiếng Việt
- **Dependencies:** T10
- **Files/modules affected:** core/providers; worker/llm; prompts
- **Database work:** prompts/prompt_versions/variables
- **Backend work:** Local HTTP generate/structured/health, paid guard
- **Frontend work:** Hiển thị provider/model health
- **Test requirements:** Unknown/paid provider blocked; schema response invalid
- **Acceptance criteria:** Prompt không hard-code service; unavailable báo đúng
- **Status:** PARTIAL — Prompt seeds/version schema và local HTTP adapter đã có; snapshot prompt/context provenance theo từng job còn thiếu.

## T12 — Glossary và Novel Memory

- **ID:** T12
- **Title:** Glossary và Novel Memory
- **Objective:** Context nhỏ nhưng nhất quán
- **Dependencies:** T11
- **Files/modules affected:** database/memory; core/context; admin/glossary
- **Database work:** entities/glossary/chapter links/summaries
- **Backend work:** Relevant retrieval, token budget, EN/ZH policies
- **Frontend work:** Glossary/translation style tối giản
- **Test requirements:** EN giữ tên; ZH term; context không vượt budget
- **Acceptance criteria:** Job lưu context/prompt revisions và không gửi toàn novel
- **Status:** PARTIAL — Relevant glossary/entities/recent summaries có query; UI chỉnh memory/glossary và token-budget/context completeness chưa hoàn tất.

## T13 — Translation job flow

- **ID:** T13
- **Title:** Translation job flow
- **Objective:** Worker tạo bản dịch từ source revision
- **Dependencies:** T12
- **Files/modules affected:** worker/translation; database/translations
- **Database work:** translation output versions/provenance
- **Backend work:** Chunk khi cần, validate, completion fencing
- **Frontend work:** Translate/retranslate và progress
- **Test requirements:** HTTP fixture + job DB; stale source không overwrite
- **Acceptance criteria:** Bản dịch lưu version, lỗi provider không bị coi completed
- **Status:** VERIFIED_FIXTURE — API/worker tạo translation với HTTP fixture; chất lượng model thật và cả en/zh chưa nghiệm thu.

## T14 — Editor và text approval

- **ID:** T14
- **Title:** Editor và text approval
- **Objective:** Human review trước TTS
- **Dependencies:** T13
- **Files/modules affected:** web/admin/studio; database/approval
- **Database work:** approved text version/by/at
- **Backend work:** Edit/approve có optimistic concurrency
- **Frontend work:** Source/translation/final editor và review notes
- **Test requirements:** Edit stale, empty approval, unauthorized
- **Acceptance criteria:** Approved text có hash/revision; chỉnh sửa bắt duyệt lại
- **Status:** PARTIAL — Edit/approve và chặn stale segment sau reapproval đã test; workflow review/editor nhiều người và optimistic edit conflict chưa nghiệm thu đầy đủ.

## T15 — Voice library và TTS adapter

- **ID:** T15
- **Title:** Voice library và TTS adapter
- **Objective:** Voice lựa chọn được, synthesis local có contract
- **Dependencies:** T14
- **Files/modules affected:** core/tts; worker/tts; admin/voices
- **Database work:** voices
- **Backend work:** getVoices/generateSegment/cost/health; paid guard
- **Frontend work:** Voice/speed/provider settings
- **Test requirements:** Disabled voice, unknown provider, invalid WAV
- **Acceptance criteria:** Không gọi paid khi flags false; voice ID không hard-code
- **Status:** PARTIAL — Voice library, CLI registration và local TTS contract/paid guards có code; chưa nối voice/runtime thật.

## T16 — Pronunciation và segmentation

- **ID:** T16
- **Title:** Pronunciation và segmentation
- **Objective:** Chia chương thành đoạn có cache identity
- **Dependencies:** T15
- **Files/modules affected:** core/text; core/pronunciation; database/segments
- **Database work:** pronunciation_rules; audio_segments; hashes
- **Backend work:** Novel override global, sentence/length segmentation
- **Frontend work:** Text đã normalize và segment list
- **Test requirements:** Unicode/whole_word, long sentence, stable hashes
- **Acceptance criteria:** Không gửi cả chapter một request; segment có thứ tự ổn định
- **Status:** PARTIAL — Segmentation, pronunciation override và Unicode boundary có unit tests; dictionary edit UI và invalidation khi đổi rules còn thiếu.

## T17 — TTS preview và Text → Voice

- **ID:** T17
- **Title:** TTS preview và Text → Voice
- **Objective:** Kiểm tra giọng trước sinh cả chương
- **Dependencies:** T16
- **Files/modules affected:** web/admin/tts; worker/preview
- **Database work:** standalone project/preview metadata
- **Backend work:** Preview job giới hạn text; independent text input
- **Frontend work:** Paste text, voice settings, preview player
- **Test requirements:** Preview không trở thành chapter final; auth download
- **Acceptance criteria:** Preview nghe được từ runtime thật khi cấu hình, lỗi rõ
- **Status:** VERIFIED_FIXTURE — Preview và Text → Voice plumbing có code/fixture audio; preview narration thực cần local TTS.

## T18 — Segment generation và regeneration

- **ID:** T18
- **Title:** Segment generation và regeneration
- **Objective:** Tái dùng phần không đổi
- **Dependencies:** T17
- **Files/modules affected:** worker/audio-segments; database/cache; studio
- **Database work:** segment status/version/provider metadata
- **Backend work:** Generate selected/full, hash cache, cancellation
- **Frontend work:** Select/generate/regenerate segment
- **Test requirements:** Sửa segment 003 chỉ gọi TTS cho 003
- **Acceptance criteria:** Cache hits giữ file cũ; progress theo generation
- **Status:** PARTIAL — Selective regeneration/cache reuse và stale-text rejection có regression test; checkpoint qua worker crash và retention segment cũ chưa hoàn tất.

## T19 — FFmpeg finalization

- **ID:** T19
- **Title:** FFmpeg finalization
- **Objective:** Ghép và encode speech có metadata QC
- **Dependencies:** T18
- **Files/modules affected:** worker/ffmpeg; core/audio
- **Database work:** audio_files duration/bytes/checksum/loudness
- **Backend work:** Safe argv, concat/normalize/encode, ffprobe
- **Frontend work:** Final generation state và preview
- **Test requirements:** FFmpeg integration: order/duration/mime/error/timeout
- **Acceptance criteria:** Final MP3 mono hợp lệ; silent/broken input không READY
- **Status:** VERIFIED_FIXTURE — FFmpeg/ffprobe tạo MP3 thật từ WAV fixture; human audio QC/loudness listening và metadata checksum đầy đủ chưa nghiệm thu.

## T20 — Storage adapters và media delivery

- **ID:** T20
- **Title:** Storage adapters và media delivery
- **Objective:** File versioned private/public đúng lifecycle
- **Dependencies:** T19
- **Files/modules affected:** worker/storage; web/media; core/storage
- **Database work:** object keys/status
- **Backend work:** Local path-safe streaming+Range; S3 adapter trước cloud
- **Frontend work:** Protected preview URLs
- **Test requirements:** Range 206/416, traversal, unpublished denied, checksum
- **Acceptance criteria:** Local audio phát/seek; cloud chỉ enable sau adapter test
- **Status:** PARTIAL — Local path guard/private media/Range có tests, S3 adapter đã có; S3/R2 credentials/service/CDN chưa kiểm tra thật.

## T21 — Audio QC và publishing

- **ID:** T21
- **Title:** Audio QC và publishing
- **Objective:** Nghe kiểm duyệt và publish có invariant
- **Dependencies:** T20
- **Files/modules affected:** database/publishing; web/admin/qc
- **Database work:** qc_by/at; published pointer/date
- **Backend work:** QC same revision, rights/takedown gates, audit
- **Frontend work:** Approve Audio/Publish và kết quả thật
- **Test requirements:** Publish chưa text/QC/rights bị từ chối
- **Acceptance criteria:** Published trỏ đúng final file; staging không lộ public
- **Status:** VERIFIED_FIXTURE — Approval, rights/QC/version gate và published-only API được test; human nghe giọng thật còn BLOCKED ở T30.

## T22 — Public novel detail và catalog

- **ID:** T22
- **Title:** Public novel detail và catalog
- **Objective:** Người nghe tìm thấy audio đã xuất bản
- **Dependencies:** T21
- **Files/modules affected:** web/home; web/novels; database/public
- **Database work:** Public indices/projections
- **Backend work:** Query published-only; duration/chapter count
- **Frontend work:** Dark catalog, detail, chapter play CTA; empty states
- **Test requirements:** API excludes raw text; missing/unpublished 404
- **Acceptance criteria:** Chỉ truyện/chương published hiện công khai
- **Status:** PARTIAL — Catalog/detail/empty state/public filtering có UI và E2E; SEO metadata/SSR public hoàn chỉnh còn thiếu.

## T23 — Persistent global player

- **ID:** T23
- **Title:** Persistent global player
- **Objective:** Phát audio qua route changes
- **Dependencies:** T22
- **Files/modules affected:** web/components/player; root layout
- **Database work:** Không
- **Backend work:** Public playback manifest/audio URL
- **Frontend work:** Play/pause/seek/prev/next/autonext/speed/volume/sleep
- **Test requirements:** Browser route change, play rejection, timer, end
- **Acceptance criteria:** Một audio element giữ time khi client navigation
- **Status:** PARTIAL — Player persistence/seek/speed/next được browser test; chưa nghiệm thu đầy đủ volume/autonext/sleep expiry trên thiết bị thật.

## T24 — Progress persistence và Continue Listening

- **ID:** T24
- **Title:** Progress persistence và Continue Listening
- **Objective:** Khôi phục chương/vị trí có anonymous owner
- **Dependencies:** T23
- **Files/modules affected:** web/player/progress; web/api/progress; database
- **Database work:** playback_progress owner+chapter
- **Backend work:** Validate/clamp/auth owner; debounce-safe upsert
- **Frontend work:** Resume CTA, local offline fallback
- **Test requirements:** Reload resume, wrong owner, out-of-order update
- **Acceptance criteria:** Quay lại tiếp tục đúng chương; không hứa cross-device anonymous
- **Status:** LOCAL_VERIFIED — Server anonymous progress và local restore qua reload/route có tests; không hứa đồng bộ anonymous xuyên thiết bị.

## T25 — Search, library và history

- **ID:** T25
- **Title:** Search, library và history
- **Objective:** Khám phá/lưu truyện sau luồng nghe
- **Dependencies:** T24
- **Files/modules affected:** web/search; library; follows; history
- **Database work:** FTS; follows/favorites/listening_history
- **Backend work:** Bounded search metadata, progress/recent projections
- **Frontend work:** Search title/alias/author/genre/tag; library/follow/history
- **Test requirements:** Published filter, no-results, duplicate follow
- **Acceptance criteria:** Tìm truyện thật và tiếp tục từ thư viện
- **Status:** PARTIAL — Search FTS/library/follow/favorite/history tối giản đã có; chưa đủ acceptance tests cho mọi field và query behavior.

## T26 — Mobile và accessibility

- **ID:** T26
- **Title:** Mobile và accessibility
- **Objective:** Luồng nghe hữu dụng trên điện thoại
- **Dependencies:** T25
- **Files/modules affected:** web/styles; player; navigation
- **Database work:** Không
- **Backend work:** Không
- **Frontend work:** Bottom nav, mini/full player, labels/focus/contrast
- **Test requirements:** Mobile viewport, keyboard, focus, no covered controls
- **Acceptance criteria:** Player/control không tràn màn hình; trạng thái lỗi đọc được
- **Status:** PARTIAL — Mobile player/navigation/no-horizontal-overflow đạt E2E; keyboard/focus/contrast audit toàn diện còn chờ.

## T27 — Observability, cost và operations

- **ID:** T27
- **Title:** Observability, cost và operations
- **Objective:** Có bằng chứng vận hành và chặn phí vô ý
- **Dependencies:** T26
- **Files/modules affected:** worker/logs; admin/jobs; runbooks
- **Database work:** provider_cost_logs; retention indices
- **Backend work:** Structured safe logs, cost guards, health summaries
- **Frontend work:** Jobs failure/retry visibility
- **Test requirements:** Secret redaction, disabled paid, retention sanity
- **Acceptance criteria:** Có job/model/audio duration trace; quota checklist rõ
- **Status:** PARTIAL — Structured job/audit/cost logs và paid guards có implementation; quota dashboard, retention/reconciliation và operation drills chưa hoàn tất.

## T28 — Deployment và GitHub readiness

- **ID:** T28
- **Title:** Deployment và GitHub readiness
- **Objective:** Source reproducible và lựa public runtime có kiểm chứng
- **Dependencies:** T27
- **Files/modules affected:** GitHub remote; CI; env example; deployment docs
- **Database work:** Backup/migration permissions
- **Backend work:** CI checks, storage/runtime compatibility spike
- **Frontend work:** Build public/admin artifact
- **Test requirements:** Fresh install/build, CI, workerd nếu dùng Workers
- **Acceptance criteria:** GitHub liên kết; không secret/audio; cloud chỉ deploy khi config/test đạt
- **Status:** PARTIAL — Node build và CI workflow đã có; repo private/branch đang chuẩn bị, PR/push/Actions/cloud runtime chưa xác nhận.

## T29 — Recovery và integration acceptance

- **ID:** T29
- **Title:** Recovery và integration acceptance
- **Objective:** Chứng minh invariants trước demo thật
- **Dependencies:** T28
- **Files/modules affected:** tests/integration; e2e; runbooks
- **Database work:** Isolated real PG test; backup/restore sample
- **Backend work:** Crash/reclaim/dedup/race/rights/QC drills
- **Frontend work:** Production-to-player E2E fixture
- **Test requirements:** All mandatory integration checks; record exact skips
- **Acceptance criteria:** Fixture results phân biệt rõ với local model real run
- **Status:** PARTIAL — 27 Vitest gồm PostgreSQL thật và 4 E2E đã PASS; backup/restore và full crash/race drills còn chờ.

## T30 — Real end-to-end vertical slice và launch checklist

- **ID:** T30
- **Title:** Real end-to-end vertical slice và launch checklist
- **Objective:** Nghiệm thu 24 bước master prompt bằng dịch/TTS thật
- **Dependencies:** T29
- **Files/modules affected:** Toàn slice; docs/runbooks/verification
- **Database work:** Real sample novel/raw/versions/jobs/audio/progress
- **Backend work:** Local LLM→edit→TTS→FFmpeg→upload→QC→publish
- **Frontend work:** Login→create/import→studio→public play→route→resume
- **Test requirements:** Run real en và zh, listen audio, mobile, backup, quota
- **Acceptance criteria:** Đủ 24 bước có evidence; thiếu model/DB/voice phải BLOCKED, không tự tick done
- **Status:** BLOCKED — Chưa có local LLM/TTS models và voice thực. Cần làm theo docs/runbooks/local-ai-setup.md, chạy en/zh/narration thật và toàn bộ 24 bước; không thay bằng fixtures.

# Zero-Cost Launch Checklist

Mục tiêu là domain là khoản cloud bắt buộc duy nhất lúc đầu, trong allowance đã kiểm chứng. Hardware/điện/giấy phép/backup vẫn có chi phí cơ hội. Checklist chưa tick là chưa xác nhận; Free không đồng nghĩa miễn phí vĩnh viễn.

- [ ] Domain thuộc operator; APP_URL/PUBLIC_APP_URL/API_URL/CDN_URL lấy từ env.
- [ ] DNS/TLS và custom domain audio hoạt động; không dùng r2.dev làm production CDN.
- [ ] Env validated; PAID_AI_ENABLED=false, PAID_TTS_ENABLED=false; không secret trong Git/client.
- [ ] Database migration đã chạy; pooled connection và quyền web/worker phù hợp; quota live kiểm tra.
- [ ] Storage S3-compatible đã cấu hình/test; private staging; published assets có Range và cache versioned.
- [ ] Public deployment được test bằng runtime đích; SSR/auth không vượt quota Free; có rollback.
- [ ] Local worker health/claim/retry/cancel/reclaim được kiểm tra; offline không ảnh hưởng audio đã publish.
- [ ] Local AI runtime/model đã cài, đủ RAM/VRAM, license phù hợp; dịch en và zh thật.
- [ ] Local TTS runtime/voice tiếng Việt đã cài, license phù hợp; preview và segment nghe rõ.
- [ ] FFmpeg/ffprobe được nhận đúng executable; merge/normalize/encode và metadata QC đạt.
- [ ] Admin account riêng, password mạnh/hash/session secure; không default credentials.
- [ ] First novel có quyền nguồn/dịch/audio/phân phối và attribution đầy đủ.
- [ ] First chapter raw được import và version/hash đúng.
- [ ] First translation được editor kiểm tra/sửa/approve; glossary/xưng hô đạt.
- [ ] First audio sinh theo segments; regeneration một đoạn giữ cache đoạn còn lại.
- [ ] Audio QC metadata và nghe thật; publish đúng revision, rights/takedown gate hoạt động.
- [ ] Playback/seek/next/sleep/route persistence/progress/Continue Listening đạt trên browser thật.
- [ ] Mobile layout và keyboard/accessibility được kiểm tra; mini/full player không che nav.
- [ ] Backup DB và storage đã tạo; restore thử một novel/chapter/audio thành công.
- [ ] Logging/jobs/audit/provider duration có dữ liệu an toàn; retention được định nghĩa.
- [ ] Quota monitoring DB compute/storage/network, Workers CPU/request, R2 bytes/operations có operator phụ trách.
- [ ] Có estimate tăng trưởng và migration path trước khi vượt allowance; không tự bật paid plan/provider.
- [ ] GitHub remote/CI hoạt động; repo visibility theo cấu hình có sẵn; generated media/models không commit.

## Quy tắc báo cáo cuối phase

Chạy lint, typecheck, core unit, DB/job integration và E2E phù hợp thay đổi. Ghi PASS/FAIL/BLOCKED, command, môi trường, model/voice thật hay fixture, và phần chưa kiểm tra. Có thể hoàn thành code của task mà acceptance môi trường vẫn BLOCKED; tuyệt đối không gọi đó là MVP end-to-end đã chạy.
