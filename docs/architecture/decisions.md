# Architecture decision records

Ngày: 2026-09-29. Decision ở đây là lựa chọn thiết kế; việc triển khai và kiểm chứng có thể chưa hoàn tất. Quota live, deployment caveat và nguồn chính thức nằm ở [overview.md](overview.md#20-cost-model).

| ID / lĩnh vực | Options | Recommended decision và lý do | Trade-off | Zero-cost alternative | Upgrade trigger |
|---|---|---|---|---|---|
| ADR-001 Frontend | Next.js, SPA Vite, Astro | Next.js App Router + React/TS strict: catalog SSR và admin cùng app, persistent layout | Hosting adapter cần kiểm tra CPU/runtime | Next Node local; export static khi launch Free không đạt | SSR p95 CPU vượt quota hoặc cần giảm bundle |
| ADR-002 Admin | App riêng, route group cùng app, CMS ngoài | `/admin` cùng Next app; reuse auth/services/UI primitives | Cần ranh giới authorization rõ, deploy chung | Cùng app local | Team/release cadence riêng, auth surface quá lớn |
| ADR-003 Backend | Next handlers, Nest/Fastify service, microservices | Next route handlers mỏng gọi domain/database services | Cần ngăn business logic tràn vào route | Node app trên máy hiện có | API cần scale/release độc lập theo metric |
| ADR-004 Database | PostgreSQL, SQLite, document DB | PostgreSQL local trước, Neon Free launch có điều kiện; transactions/FTS/queue sẵn | Connection/poll tiêu compute | PostgreSQL local | Storage/CU/availability vượt free plan |
| ADR-005 ORM | Prisma, Drizzle, SQL + pg | Parameterized `pg` + SQL migrations: thấy rõ locking/FK/query và ít runtime machinery | Tự duy trì row mapping/type validation | Cùng stack miễn phí | Mapping complexity vượt lợi ích; có thể thêm query builder giữ schema |
| ADR-006 Auth | Hosted auth, Auth.js, single-admin credentials | Admin bootstrap + salted password hash + revocable secure sessions; public anonymous trước | Cần tự kiểm chứng CSRF/session/throttle; chưa full user auth | Giữ admin-only và anonymous progress | Nhiều editor/public accounts cần identity integration |
| ADR-007 Queue | PG jobs, BullMQ, RabbitMQ/cloud | PG lease + SKIP LOCKED + fencing: enqueue domain+job atomically | Polling, queue load chung DB, không exactly-once provider calls | Batch worker thủ công theo phiên | Queue wait/SLA hoặc DB contention sau tuning |
| ADR-008 Storage | Local FS, R2/S3, binary DB | Local FS adapter development; S3-compatible R2 cho public sau integration test | Filesystem không dùng trên serverless, R2 overage có tiền | Local disk cho validation; giảm catalog public | GB-month/operations vượt allowance hoặc durability yêu cầu cao hơn |
| ADR-009 CDN | Direct origin, R2 custom domain, CDN riêng | R2 custom domain và immutable versioned audio, Range test | Cache/rights takedown cần purge, custom domain config | Direct local media cho dev | Media error/hit ratio/concurrency không đạt playback budget |
| ADR-010 Search | SQL ILIKE, PG FTS/trgm, Elasticsearch | PG FTS simple/unaccent khi có; add trgm chỉ sau cần fuzzy | Vietnamese tokenization cần thử | ILIKE bounded catalog nhỏ | Search p95 không đạt sau index/query tối ưu |
| ADR-011 Vector | Không vector, pgvector, dedicated DB | Không vector trong MVP; retrieval glossary/entity exact + summaries | Semantic context có thể thiếu | Alias/glossary tốt hơn | Đánh giá cho thấy missing context giải quyết được bằng semantic retrieval |
| ADR-012 Local AI | Ollama, llama.cpp, provider-specific SDK | HTTP OpenAI-compatible adapter; model/config bên ngoài domain | Structured output/quality khác từng runtime | Model local có giấy phép phù hợp phần cứng | Chất lượng/throughput benchmark không đạt lịch xuất bản |
| ADR-013 Cloud AI | OpenAI/Gemini/Anthropic/OpenRouter | Chưa bật; adapter sau cost policy và budget reservation | Cần giá/current terms và dữ liệu gửi đi | Local LLM + human review | Chi phí/quality/audio-hour tốt hơn local và có ngân sách |
| ADR-014 Local TTS | Runtime Việt local, generic HTTP bridge, cloud | HTTP adapter trả WAV và voice library configurable; lựa model sau nghe benchmark/license | Chưa đảm bảo runtime đã cài hoặc voice nào khả dụng | Local model được cấp phép hoặc thu giọng có quyền | RTF/chất lượng/pronunciation không đạt |
| ADR-015 Cloud TTS | OpenAI, ElevenLabs, Google/Azure, FPT/Viettel | Chưa bật; interface generateSegment + voices + cost/health | Model/voice rights và phí theo usage khác nhau | Local TTS; giảm nhịp xuất bản | Paid economics/quality thắng local, flags và budget được bật rõ ràng |
| ADR-016 Audio encoding | MP3, AAC, Opus/HLS | MP3 mono 48 kbps khởi điểm, WAV intermediate, FFmpeg/ffprobe local | 32/64 kbps cần A/B; chưa adaptive streaming | Toolchain local; bitrate thấp nếu QC đạt | Listening test/storage metrics chứng minh codec/bitrate khác hữu ích |
| ADR-017 Monitoring | Logs local, hosted SaaS, full OTel | Structured logs + jobs/audit/provider-cost events, retention | Không có tracing cross-service ngay | JSON logs + SQL dashboards | MTTR/volume không quản lý được bằng hiện tại |
| ADR-018 Deployment | Node, Workers adapter, Vercel/VM | Node local là baseline; Workers Free là target có compatibility/CPU gate | Không hứa Next SSR chạy được dưới 10ms; cloud cần S3 adapter | Static catalog/API nhẹ hoặc local validation | Benchmark vượt limits → duyệt low-cost Node/Workers Paid |
| ADR-019 CI/CD | GitHub Actions, local scripts, hosting build | GitHub Actions lint/typecheck/unit/build/DB integration khi configured; deploy opt-in | CI quota/secret governance phụ thuộc account | Chạy cùng npm scripts local | Runtime/test matrix/CI time vượt allowance hiện tại |
| ADR-020 Prompts | Hard-code, files, versioned DB | Versioned file seeds + DB prompt versions, log checksum | Hai nguồn phải sync qua migration/seed rõ | Git assets + immutable version IDs | Nontechnical editor cần prompt UI và rollback |

## Những quyết định cần bảo toàn khi nâng cấp

1. Domain không phụ thuộc LLM/TTS/storage/queue SDK. Provider payload được chuyển ở adapter.
2. Rights/QC/revision/cost guards là server invariants, không thể bypass bằng nút UI/API trực tiếp.
3. Anonymous progress thiết kế owner rõ và có merge account sau; không ngầm hứa cross-device.
4. `PAID_AI_ENABLED=false` và `PAID_TTS_ENABLED=false` là default. Thiếu price/budget provider phải fail closed trước request.
5. Không chia nhiều app/service/package khi một monolith đáp ứng tốt.

## Quyết định hosting cần xem lại trước launch

Tài liệu Cloudflare ngày kiểm tra khuyến nghị vinext beta cho app Next mới, còn OpenNext được giữ cho dự án tương thích. Chọn Node Next chuẩn trước để domain độc lập, rồi làm compatibility spike trên artifact thật. Chưa coi OpenNext/vinext là cấu hình production hoàn tất. Không dùng Vercel Hobby làm giả định thương mại mặc định. Cloud fees/model licenses phải kiểm tra ở thời điểm provision; số quota trong plan không là bảo đảm dài hạn.
