# SDD — Thiết kế Ghiền Audio theo mã nguồn

Phiên bản 1.0; ngày 13/10/2026; liên kết [SRS và acceptance criteria](SRS.md), [coding convention/nợ kỹ thuật](ENGINEERING.md). `P:` là `C:/Users/phuc/Documents/ChatGPT/ghiền audio/work/ghien-audio-site`; `L:` là `C:/Users/phuc/Documents/ChatGPT/ghiền audio`. Các hình mô tả code hiện có, không chứng minh đã deploy, có người dùng thật hoặc inference thật.

## 1. Hai mặt phẳng hệ thống

Public là ứng dụng Vinext chạy App Router/React trên Cloudflare Worker, D1 và R2. Browser nghe MP3 qua API cùng origin; auth tài khoản dùng cookie của Ghiền Audio. Local là ứng dụng Next.js Node.js với PostgreSQL, worker, LLM/TTS loopback, FFmpeg và storage adapter. Hai mặt phẳng không dùng chung bảng: D1 `progress` có khóa listener/chapter; PostgreSQL `playback_progress` khóa listener/novel. UI Studio có ở L, không được vẽ vào P.

Hình 1 thể hiện bối cảnh public và API publisher thực tế. Publisher là client được cấu hình token; mũi tên này không khẳng định worker local tự đồng bộ.

**Hình 1 — Context diagram public.** Nguồn: P `app/api/[...path]/route.ts`, `features/accounts/server/auth.ts`, `features/admin/server/admin.ts`, `db/storage.ts`, `features/accounts/server/reset-mail.ts`.

```mermaid
flowchart LR
  Guest[Khách nghe truyện] -->|HTTPS catalog, MP3, progress| Public[Ghiền Audio public]
  Listener[Người dùng LISTENER] -->|Cookie session, hồ sơ, bình luận| Public
  Admin[Quản trị viên ADMIN] -->|Metadata, trang chủ, upload MP3| Public
  Publisher[Client publisher có PUBLISH_TOKEN] -->|Bearer sync metadata và media| Public
  Public --> D1[(Cloudflare D1)]
  Public --> R2[(Cloudflare R2)]
  Public -->|Reset email khi cấu hình hợp lệ| Mail[SMTP2GO hoặc Apps Script]
  Mail -->|Link một lần| Listener
```

## 2. Quy trình nghiệp vụ và trạng thái

Hình 2 chỉ vẽ luồng public đang có: catalog có thể chứa preview không có chapter. Upload MP3 chưa có nghĩa published; admin phải lưu chapter published với metadata hợp lệ. Quyền QC/text phiên bản local không tồn tại dưới dạng workflow tương đương trong D1.

**Hình 2 — Activity/business process public.** Nguồn: P `features/novels/domain/novel-status.ts`, `features/admin/server/admin-chapters.ts`, API `novels/`, `media/`, `progress`.

```mermaid
flowchart TD
  A[Khám phá hoặc tìm truyện] --> B[Mở truyện visible]
  B --> C{Có chương PUBLISHED và audio?}
  C -->|Chưa có| D[Hiện Sắp ra mắt hoặc Đang cập nhật]
  C -->|Có| E[Chọn chương hoặc Tiếp tục nghe]
  E --> F[Player tải metadata và phát sau tương tác]
  F --> G[Lưu local và đồng bộ progress theo listener]
  G --> H{Hết chương?}
  H -->|Chưa| F
  H -->|Có, auto next bật và còn chương| E
  H -->|Cuối queue hoặc auto next tắt| I[Dừng và giữ vị trí]
  J[ADMIN upload MP3 vào R2] --> K[Audio key chưa public]
  K --> M{Lưu chapter published, revision và audio hợp lệ?}
  M -->|Không| N[Draft hoặc lỗi validation/conflict]
  M -->|Có| O[D1 batch lưu cloud chapter, refresh tổng, audit]
  O --> C
```

Local dùng trạng thái dài trong `L:packages/core/src/state.ts`; transitions được kiểm tra tại database transaction. Đường đi chính là IMPORTED → TRANSLATION_QUEUED → TRANSLATING → TRANSLATED → EDITING/TEXT_APPROVED → TTS_QUEUED → GENERATING_AUDIO → AUDIO_READY → READY_TO_PUBLISH → PUBLISHED. Review state có trong enum nhưng không phải mọi trạng thái đều có màn hình riêng. PUBLISHED không cho transition sang editing theo bảng hiện tại, nên republish local không được gọi là hoàn chỉnh. Retry delay hiện exponential cap 300 giây; chưa có jitter như kế hoạch trước đó.

## 3. Phân rã thành phần

Hình 3 cho thấy ranh giới React/UI và service phía server. Public route dùng raw SQL `db.prepare().bind()`, còn Drizzle schema là nguồn migration; không vẽ runtime truy vấn đều đi qua Drizzle ORM.

**Hình 3 — Component diagram public.** Nguồn: P `app/layout.tsx`, `components/shell.tsx`, `shared/api/client.ts`, `lib/*.ts`, API catch-all.

```mermaid
flowchart TB
  subgraph Browser[Browser React]
    Shell[Shell và điều hướng]
    Views[Home, Search, Detail, Lists, Profile, Admin]
    Player[PlayerProvider và GlobalPlayer]
    Audio[HTMLAudioElement duy nhất]
    Local[(localStorage theo identity)]
    Client[api và useResource]
    Shell --> Views
    Shell --> Player
    Player --> Audio
    Player --> Local
    Views --> Client
    Player --> Client
  end
  subgraph Worker[Vinext Cloudflare Worker]
    Router[app/api catch-all route]
    Auth[auth và password-crypto]
    Reset[password-reset và reset-mail]
    Collections[collections]
    Community[community]
    Admin[admin và admin-chapters]
    Store[catalog-store env bindings]
    Router --> Auth
    Auth --> Reset
    Router --> Collections
    Router --> Community
    Community --> Auth
    Router --> Admin
    Admin --> Auth
    Router --> Store
  end
  Client -->|same-origin JSON, cookie| Router
  Audio -->|GET MP3 và Range| Router
  Store --> D1[(D1)]
  Store --> R2[(R2)]
  Auth --> D1
  Collections --> D1
  Community --> D1
  Community --> R2
  Admin --> D1
  Admin --> R2
  Reset --> D1
  Reset --> Mail[Email provider]
```

PlayerProvider ở Shell bao `children`, không có key theo pathname, giữ `<audio>` qua Link navigation. Khi account identity đổi, Shell gọi reload để đổi scope storage; không hứa phát không gián đoạn trong lúc login/logout. Progress server có listener cookie hoặc `account:uuid`; local storage key được scope riêng để không hiển thị lịch sử account trước sau signout.

## 4. Mô hình dữ liệu public

Hình 4 vẽ quan hệ **FK thật**, không thêm users→progress/library/collections vì SQLite không có FK đó. `admin_audit.actor` cũng không là FK. Nullable novel/user/parent ở comments thể hiện schema, dù API create luôn đòi novel/user hợp lệ. Từ điển đủ trường và DTO nằm trong SRS §6.

**Hình 4 — ERD D1.** Nguồn: P `db/schema.ts` và migrations `drizzle/0000..0008*.sql`.

```mermaid
erDiagram
  NOVELS ||--o{ CHAPTERS : contains
  CHAPTERS ||--o{ PROGRESS : saved_for
  NOVELS ||--o{ LIBRARY : saved_by
  NOVELS ||--o{ COLLECTION_ITEMS : listed_in
  COLLECTIONS ||--o{ COLLECTION_ITEMS : contains
  USERS ||--o{ USER_SESSIONS : owns
  USERS ||--o{ PASSWORD_RESET_TOKENS : requests
  NOVELS o|--o{ COMMENTS : topic
  USERS o|--o{ COMMENTS : authors
  COMMENTS o|--o{ COMMENTS : replies
  NOVELS {
    text id PK
    text data
    integer visible
    text admin_overrides
    integer revision
  }
  CHAPTERS {
    text id PK
    text novel_id FK
    text data
    text audio_key
    text managed_by
    integer revision
  }
  PROGRESS {
    text listener PK
    text chapter_id PK,FK
    real position
    text updated_at
  }
  LIBRARY {
    text listener PK
    text novel_id PK,FK
    text kind PK
  }
  COLLECTIONS {
    text id PK
    text listener
    text name
    text name_key
    text created_at
  }
  COLLECTION_ITEMS {
    text collection_id PK,FK
    text novel_id PK,FK
  }
  USERS {
    text id PK
    text email UK
    text name
    text password_hash
    text role
    text member_badge
    text avatar_key
    text banner_key
    text bio
    text created_at
  }
  USER_SESSIONS {
    text token_hash PK
    text user_id FK
    text expires_at
  }
  PASSWORD_RESET_TOKENS {
    text token_hash PK
    text user_id FK
    text created_at
    text expires_at
  }
  COMMENTS {
    text id PK
    text novel_id FK
    text user_id FK
    text parent_id FK
    text body
    text created_at
    text updated_at
    text deleted_at
    text deleted_by
  }
  AUTH_ATTEMPTS {
    text key PK
    integer count
    text expires_at
  }
  SITE_SETTINGS {
    text key PK
    text value
    integer revision
    text updated_at
  }
  ADMIN_AUDIT {
    text id PK
    text actor
    text action
    text target
    text details
    text created_at
  }
```

Unique thêm ngoài ERD: chapter `(novel_id,json_extract(data,'$.number'))`; collections `(listener,name_key)`. R2 chứa file binary, D1 chỉ giữ object key. D1 `novels.data`/`chapters.data` là projection JSON; không có bảng source_text, prompt, segment hoặc QC trên public.

## 5. Trình tự player và progress

Hình 5 liên kết SRS P-02/P-03/P-04. Cookie identity được quyết định server; URL media kiểm tra quyền xuất bản mỗi lần. GET media dùng R2 range, không gửi URL raw R2 public cho browser.

**Hình 5 — Sequence phát và lưu tiến độ public.** Nguồn: P `features/listening/components/player-context.tsx`, `features/accounts/server/auth.ts:listenerIdentity`, API `novels/`, `media/`, `progress`.

```mermaid
sequenceDiagram
  actor U as Người nghe
  participant V as NovelDetail
  participant P as PlayerProvider
  participant A as API Worker
  participant D as D1
  participant R as R2
  participant L as localStorage
  U->>V: Mở truyện
  V->>A: GET /api/novels/id
  A->>D: visible novel + PUBLISHED chapters có key
  D-->>A: Public metadata
  A-->>V: Novel + chapter queue
  U->>V: Chọn phát
  V->>P: play(novel,chapter,queue)
  P->>L: Tìm progress của chapter trong identity scope
  P->>A: audio GET /api/media/key (có thể Range)
  A->>D: Kiểm tra visible + PUBLISHED + key
  A->>R: get(key,range headers)
  R-->>A: body, size, range
  A-->>P: audio/mpeg 200 hoặc 206
  P->>P: loadedmetadata, seek và playback
  loop Mỗi 10 giây đang phát / pause / seek
    P->>L: Lưu player và tối đa 100 progress
    P->>A: POST /api/progress chapterId,novelId,positionSeconds
    A->>A: Same Origin và listenerIdentity
    A->>D: Xác minh chapter; clamp position; upsert owner/chapter
    alt Thành công
      A-->>P: ok
    else Mất mạng hoặc server lỗi
      A-->>P: error
      P->>P: Hiện chưa đồng bộ, giữ local copy
    end
  end
```

## 6. Triển khai và ranh giới môi trường

Hình 6 phân biệt cấu hình chạy hiện có và thành phần cần người vận hành cung cấp. `.openai/hosting.json` khai báo DB/BUCKET; presence của tệp không phải log deployment. Node/npm và Vinext build là công cụ tạo artifact, không chạy LLM trong HTTP Worker.

**Hình 6 — Deployment diagram và ranh giới local/public.** Nguồn: P `.openai/hosting.json`, `vite.config.ts`, `scripts/run-framework.mjs`, `db/storage.ts`; L `package.json`, `apps/worker/src/index.ts`, `packages/storage/src/index.ts`.

```mermaid
flowchart LR
  subgraph UserDevice[Thiết bị người nghe]
    Browser[Browser và localStorage]
  end
  subgraph PublicCloud[Public hosting]
    Dispatch[HTTPS hosting dispatch]
    Web[Vinext Worker artifact]
    D1[(D1 binding DB)]
    R2[(R2 binding BUCKET)]
    Dispatch --> Web
    Web --> D1
    Web --> R2
  end
  Browser -->|HTTPS cùng origin| Dispatch
  subgraph LocalMachine[Máy phát triển / sản xuất local]
    LocalWeb[Next.js Node.js web]
    Pg[(PostgreSQL)]
    Worker[Node.js job worker]
    LLM[LLM HTTP loopback do operator cài]
    TTS[TTS HTTP loopback và voice do operator cài]
    FF[FFmpeg / ffprobe]
    Files[(Local storage hoặc S3 adapter)]
    LocalWeb --> Pg
    LocalWeb --> Files
    Worker -->|Claim heartbeat complete| Pg
    Worker --> LLM
    Worker --> TTS
    Worker --> FF
    Worker --> Files
  end
  Publisher[Publisher client có token] -->|PUT media rồi POST sync| Dispatch
  Mail[SMTP2GO hoặc Apps Script] <-->|Reset email outbound| Web
```

Local Files không được nối thẳng R2 public như “đã đồng bộ”: object key local versioned khác key public. Public chapter sync đòi key `<novel>/<chapter>/<hex>.mp3`; runner local tạo `novels/.../audio/v<version>/<lease>/chapter.mp3`. Cần bước uploader/mapper client và bằng chứng chạy riêng. Khi máy worker tắt, public file đã upload D1/R2 vẫn có thể phát; nội dung mới không được sản xuất.

## 7. Sequence production local

Hình 7 dùng database transaction và lease thực trong code. Nó mô tả orchestration có mã; không khẳng định chất lượng dịch, giọng đọc hoặc thời gian hoàn tất.

**Hình 7 — Sequence local job → QC → publish.** Nguồn: L `packages/database/src/production.ts`, `jobs.ts`; `apps/worker/src/index.ts`, `runner.ts`, `providers.ts`; `packages/core/src/state.ts`.

```mermaid
sequenceDiagram
  actor E as Staff local
  participant W as Next.js local API
  participant D as PostgreSQL
  participant J as Worker local
  participant T as TTS loopback
  participant F as FFmpeg/ffprobe
  participant S as Storage adapter
  E->>W: Approve text, chọn enabled voice, generate_audio
  W->>D: Lock chapter, snapshot text_version, upsert segments và enqueue
  D-->>W: TTS_QUEUED + job
  J->>D: Claim SKIP LOCKED, lease token, attempt
  D-->>J: Claimed job
  loop Mỗi segment chưa có cache READY
    J->>T: POST audio/speech text, voice, speed, WAV
    T-->>J: WAV bytes (hoặc lỗi)
    J->>F: Standardize và probe
    F-->>J: Audio + duration
    J->>S: Upload segment theo generation và lease
    J->>D: Progress với lease còn sống
  end
  J->>F: Merge + normalize + encode MP3
  F-->>J: Final MP3 + duration
  J->>S: Upload final version/lease key
  J->>D: Complete trong transaction, kiểm tra lease + audio version
  alt Token hết hạn / cancelled / version sai
    D-->>J: Reject result
  else Token và segments hợp lệ
    D-->>J: AUDIO_READY, file QC PENDING, job COMPLETED
  end
  E->>W: Nghe và approve_audio
  W->>D: All current segments READY; QC APPROVED
  E->>W: Publish với quyền ADMIN
  W->>D: Rights + takedown + QC + version + state hợp lệ
  D-->>W: PUBLISHED local
  Note over W,S: Publish local chưa đồng nghĩa sync lên public D1/R2
```

## 8. Quyết định kiến trúc và phương án cân nhắc

Các lựa chọn dưới đây giải thích thiết kế đang tồn tại hoặc đề xuất tiếp tục; không gán một quyết định quá khứ cho tác giả khi chưa có biên bản. ADR cũ local ở `L:docs/architecture/decisions.md`; bổ sung ADR mới phải ghi ngày, người phê duyệt, commit và lý do thay đổi.

| Quyết định hiện tại | Lý do hợp lý với scope | Phương án khác và đánh đổi |
|---|---|---|
| D1/R2 public tách production PostgreSQL local | Public chỉ cần projection nhẹ và media, không phụ thuộc model đang chạy; worker/FFmpeg không nằm request lifecycle | Dùng chung PostgreSQL: ít sync/schema hơn nhưng cần kết nối cloud/runtime phù hợp và tách truy cập sản xuất |
| App Router qua Vinext ở public | Tái dùng React UI/route structure và bindings Cloudflare đã có | Node.js Next.js: runtime khác, deployment riêng; cần benchmark/compatibility thực trước đổi |
| JSON metadata + raw prepared SQL ở D1 | Sync projection nhanh, patch admin metadata linh hoạt | Schema relational nhiều cột: kiểm tra ràng buộc/index rõ hơn; cần migration và projection mapper |
| HTMLAudioElement gốc | Browser native playback/Range, một state qua client routes | Mount player mỗi trang dễ reset audio; custom Web Audio tăng phức tạp chưa cần |
| Cookie owner guest/account | Không bắt login để nghe/save; signed account giữ dữ liệu server theo user | Chỉ account: đơn giản ownership nhưng tăng friction; chỉ localStorage: mất khả năng server restore/multi-device |
| Revision CAS và D1 batch | Hạn chế lost update, audit nhất quán khi admin và publisher cùng sửa | Last-write-wins dễ ghi đè; distributed locking tăng chi phí vận hành |
| Local PostgreSQL queue + lease | Tận dụng DB/transaction/constraints để claim/fence; tách UI khỏi inference dài | Redis/BullMQ hoặc cloud queue: thêm hạ tầng, chỉ cân nhắc sau benchmark backlog/concurrency |
| Loopback local providers | Chặn gọi cloud adapter khi chưa triển khai/cho phép; operator tự chọn model/voice | Paid provider cần cost guard, pricing/budget và adapter riêng; endpoint loopback không tự chứng minh provider thực sự local |

## 9. Thiết kế lỗi, bảo mật và vận hành

Public: POST kiểm tra Origin; session cookie HttpOnly/Lax/Secure ở production; passwords scrypt với salt; SQL có parameters. RBAC kiểm tra trong service, không dựa việc ẩn nút UI. R2 object private truy xuất qua API kiểm tra visible/published. Profile image parser kiểm tra WebP và byte bound; MP3 upload kiểm tra MIME/header/stream length. Chưa có giải mã/probe server xác minh duration MP3; duration từ browser metadata admin được service chấp nhận trong giới hạn. Media Range do R2 xử lý, chưa coi mọi case range sai đã có hành vi HTTP 416 rõ ràng.

Local: transaction lock chapter, FK version và segment text_version chống stale narration; lease token chống worker cũ commit. HTTP provider không nhận arbitrary URL từ public input. Work directory theo job/lease và FFmpeg argv; adapter local không có signed URL bảo vệ riêng, route media kiểm tra staff/public rights trước delivery. S3 signed URL sau redirect có TTL 3600 giây; takedown chưa có bằng chứng purge/revoke URL đã cấp ngay lập tức.

Public mail gửi `after()` khi đã trả lời request; nhận response chung không chứng minh thư tới nơi. Adapter có timeout và kiểm tra trạng thái provider; log delivery failure không kèm email/token. Readiness mới `server/health.ts` kiểm tra D1 sqlite_master đủ bốn bảng novels/chapters/users/progress và R2 HEAD, deadline2500ms; GET/HEAD trả200/503 chung/no-store, HEAD không body. Chưa có minh chứng alert/uptime dài hạn; health không thay drill.

Runbook cần lưu version artifact/migrations, secrets phía hosting, rollback, backup restore, health/DB/media probes và cảnh báo. CI/CD và số lần deploy phải lấy log thực; không suy từ `package.json`, workflow YAML hoặc Dockerfile. Xem hồ sơ kiểm thử/vận hành được bổ sung cùng rubric; tài liệu này không tự chấm điểm TC2.6.

## 10. Đối chiếu ngẫu nhiên sơ đồ với code

| Điểm đối chiếu | Kỳ vọng khi reviewer đọc code |
|---|---|
| Hình 1/3 auth | Có `ghien_session` và D1 `user_sessions`, không nhầm thành SIWC hoặc PostgreSQL session |
| Hình 3/5 player | Shell chứa PlayerProvider, provider chứa một `<audio>`; `save()` và interval 10000 |
| Hình 4 relationships | FK collection_items/chapters/comments trùng schema; không tạo FK giả giữa guest listener và users |
| Hình 6 deployment | Hosting DB/BUCKET bindings; local packages/core/database/storage + worker; không nối inference vào Worker public |
| Hình 7 fencing/publish | `ownedJob` kiểm token/worker/expiry; local publish kiểm rights/QC/current version; không tự sync public |

Mục tiêu đối chiếu là 100% điểm được chọn khớp mã tại commit nộp. Cần kiểm tra lại cả 5 điểm sau mọi sửa code, ghi discrepancy và commit sửa trong tiến độ; chưa có biên bản kiểm tra hội đồng ở phiên tài liệu này.
