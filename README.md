# Ghiền Audio

Nền tảng truyện audio với hai luồng chính: **Import → Translate → Edit → TTS → QC → Publish** và **Discover → Play → Continue Listening**.

Monorepo npm workspaces dùng Next.js App Router, TypeScript strict, PostgreSQL qua pg/SQL migrations, worker Node.js, local LLM/TTS, FFmpeg và storage adapters local/S3. Hai cờ paid mặc định tắt.

## Trạng thái hiện tại

**Lộ trình hiện hành: [5 giai đoạn trong 11 tuần](docs/architecture/project-roadmap.md). Giai đoạn 0 đã được chủ dự án xác nhận hoàn tất; hiện thực hiện giai đoạn 1 — UI/UX (2 tuần).** Các số liệu bên dưới mô tả mốc triển khai khung; kết quả chạy model thật và Sites mới nhất nằm trong [biên bản kiểm chứng](docs/runbooks/verification.md).

Cập nhật 2026-10-01: đã có luồng local từ đăng nhập/import tới phát audio và lưu tiến độ; Qwen/VieNeu đã chạy mẫu thật EN→VI→MP3. Sites công khai v3 dùng D1/R2, có một chương mẫu. Kiểm thử tự động pipeline vẫn dùng **LLM/TTS HTTP fixtures**; chưa nghiệm thu đầy đủ chất lượng dịch/giọng đọc hoặc task 30.

| Phạm vi | Kết quả |
|---|---|
| Architecture/data/pipeline/ADR | Đủ 24 mục và đúng 30 implementation tasks |
| App/admin/API/worker/PostgreSQL/FFmpeg/local media | Có implementation và pipeline fixture đã chạy |
| Vitest | 27 PASS, gồm PostgreSQL thật kiểm tra competing worker sessions |
| Playwright | 4 PASS: 3 player/mobile/empty-state fixtures, 1 API/DB/worker/FFmpeg với provider fixtures |
| Typecheck/lint/Node production build | PASS ở lượt xác nhận cuối ngày 2026-10-01 |
| Dịch en/zh, narration tiếng Việt thực | Mẫu EN→VI và giọng Mai Anh chạy được; chưa nghiệm thu ZH/chương dài/chất lượng toàn diện |
| S3/R2/CDN/public hosting | Sites công khai dùng D1/R2 đã chạy; chưa nghiệm thu các nhà cung cấp khác |
| GitHub | Repo private [FuryGhost-xv/ghien-audio](https://github.com/FuryGhost-xv/ghien-audio), nhánh [codex/mvp-vertical-slice](https://github.com/FuryGhost-xv/ghien-audio/tree/codex/mvp-vertical-slice) |

Vite starter cũ được giữ nguyên tại `legacy/vite-starter`; lịch sử main được bảo toàn. Kiểm tra trạng thái CI của nhánh/PR trên GitHub trước khi merge.

Phần còn dở: UI chỉnh glossary/Novel Memory/prompt, snapshot prompt/context đầy đủ cho từng translation job, SEO/SSR public hoàn chỉnh, retention cho WAV/segment phiên bản cũ, backup/restore drill và public cloud launch. Xem [trạng thái từng task](docs/architecture/mvp-plan.md) và [phạm vi kiểm thử](docs/runbooks/verification.md).

## Yêu cầu local

- Node.js 22 trở lên và npm; chạy lệnh tại repository root.
- PostgreSQL với database ghien_audio, hoặc dùng local database helper tại port 5433.
- LLM endpoint local tương thích OpenAI, model thực trong LOCAL_LLM_MODEL.
- TTS endpoint trả WAV theo worker contract và voice tiếng Việt có quyền sử dụng. Repository không cung cấp model/voice weights.
- FFmpeg và ffprobe; đặt FFMPEG_PATH/FFPROBE_PATH nếu không có trong PATH. Kiểm thử dùng binaries từ installer dependencies.

Đọc [Thiết lập AI và TTS local](docs/runbooks/local-ai-setup.md) để hoàn thành phần đang bị chặn. Local gateway vẫn có thể forward cloud; không cấu hình cloud model/API khi paid flags đang tắt. Không mở DB/model endpoint ra Internet.

## Cấu hình và lệnh

Tạo .env từ [.env.example](.env.example) nhưng không ghi đè .env đã có. Đặt password DB/admin riêng và SESSION_SECRET ngẫu nhiên tối thiểu 32 ký tự. Giữ PAID_AI_ENABLED=false và PAID_TTS_ENABLED=false. Không commit secrets, generated audio, model weights hoặc DB dump. Domain lấy từ APP_URL/PUBLIC_APP_URL/API_URL/CDN_URL.

| Lệnh | Tác dụng |
|---|---|
| `npm ci` | Cài theo lockfile; dùng npm install khi cập nhật dependencies có chủ ý |
| `npm run db:local` | PostgreSQL local 127.0.0.1:5433, cần LOCAL_DB_PASSWORD riêng; giữ terminal mở |
| `npm run db:migrate` | Chạy migrations theo DATABASE_URL |
| `npm run admin:create` | Bootstrap bằng ADMIN_EMAIL/ADMIN_PASSWORD |
| `npm run voice:add -- <runtime-voice-id> "Tên giọng"` | Đăng ký voice đã có trong runtime; không tải model |
| `npm run dev` | Web local tại http://127.0.0.1:3000 |
| `npm run worker` | Worker local; cần DB, model/runtime và FFmpeg theo loại job |
| `npm run typecheck` | TypeScript root và web |
| `npm run lint` | ESLint |
| `npm test` | Vitest; cần TEST_DATABASE_URL riêng để chạy bài PostgreSQL thật |
| `npm run test:e2e` | Playwright; env/DB/browser theo verification runbook |
| `npm run build` | Production web build trên Node |
| `npm start` | Chạy production web build local |
| `npm run check` | Typecheck → lint → Vitest → build, không gồm Playwright |

Thứ tự vận hành: DB → migrations → admin/voice → web → worker. Mỗi tiến trình dài chạy trong terminal riêng. Worker offline giữ jobs queued. Với managed DB free tier, dừng worker khi hết phiên sản xuất để polling không giữ compute luôn thức.

Cloud launch cần remote object storage và kiểm tra runtime/CPU thực; Node build pass không chứng minh Workers Free phù hợp. Production chưa được coi là miễn phí hoặc sẵn sàng trước khi kiểm tra account/quotas/runtime. Hardware, điện và quyền dùng model/voice vẫn cần tính riêng.

## Tài liệu

- [Kiến trúc và quota có nguồn chính thức](docs/architecture/overview.md)
- [30 task và checklist launch](docs/architecture/mvp-plan.md)
- [Data model](docs/architecture/data-model.md)
- [Production pipeline](docs/architecture/production-pipeline.md)
- [Architecture decisions](docs/architecture/decisions.md)
- [Thiết lập AI và TTS local](docs/runbooks/local-ai-setup.md)
- [Vận hành và recovery](docs/runbooks/operations.md)
- [Kết quả kiểm thử và nghiệm thu 24 bước](docs/runbooks/verification.md)
