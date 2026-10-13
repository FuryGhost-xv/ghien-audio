# CI/CD và vận hành

Production hiện dùng Sites, Worker/D1/R2 và audience public. `.openai/hosting.json` giữ đúng project ID/bindings. Publisher token, mail gateway secret và thông tin account không vào Git hoặc artifact. Không thay audience để deploy.

## Kiểm tra và tái tạo

Node24; `npm ci --workspaces=false --include=dev --include=optional`. Các lệnh chính: typecheck, lint (0 warning), test:coverage, quality:duplication, security:secrets, build, test:e2e. Gitleaks8.30.1 lấy từ official release và xác minh checksum. Trên Windows phiên này launcher npm của host lỗi đường dẫn; dùng entrypoint npm chính thức hoặc shim ignored `.sites-runtime/bin/npm.cmd`, không commit launcher/path máy cá nhân vào source.

`.github/workflows/quality.yml` chạy khi push nhánh `codex/site-ui` hoặc PR, permissions contents-read, không deploy từ PR. Chặng1 build/typecheck; 2 lint/duplication; 3 unit/integration/API/coverage/E2E; 4 secret/history và production dependency audit; 5 Docker+Worker artifact; 6 staging deploy/readiness **chỉ khi cấu hình được bật**. Không đếm chặng skipped thành deploy. Không đếm phiên Sites được agent xuất bản thành auto deploy CI. Run/log/artifact phải đúng SHA. Upload artifacts cuối cả khi fail; không đưa DB/runtime/tools download vào artifact.

## Staging độc lập

Chưa có staging secret/tài nguyên được xác minh cho pipeline này. Chủ hạ tầng cần cấp tài nguyên/credential phù hợp, không dán secret vào chat/Markdown. Secrets: `STAGING_CLOUDFLARE_API_TOKEN`, `STAGING_CLOUDFLARE_ACCOUNT_ID`; variables: `STAGING_ENABLED=true`, `STAGING_WORKER_NAME`, `STAGING_D1_ID`, `STAGING_D1_NAME`, `STAGING_R2_BUCKET`, `STAGING_SITE_URL`. Ba tên tài nguyên bắt buộc có prefix `ghien-audio-staging-`; D1 dùng ID thật, URL HTTPS riêng và không thuộc `.chatgpt.site`.

`scripts/deploy-staging.mjs` chỉ cấu hình Worker build với D1/R2 staging, applies migrations trên DB staging, deploy rồi probe health. Cấu hình generated `.qa` ignored; secret chỉ trong env. Mail/publisher production không được copy. Post-deploy receipt chỉ ghi SHA/timestamp/URL/health. Chưa thực hiện remote deployment này; cần xác minh quyền token chỉ trên tài nguyên được chọn, billing/quota và staging URL trước bật.

## Docker demo

Dockerfile build source/lockfile rồi chạy Worker local emulator ở8787. Không xem Docker demo là container runtime production Sites. Docker CLI chưa có trên máy này; CI cần build để nghiệm thu. Image demo ban đầu không có dữ liệu; apply migrations local vào DB hoặc chạy fixture tại container riêng trước demo. Không mount `.wrangler/state` của production/client vào test. `.dockerignore` loại secrets/runtime/db/outputs. Không publish Docker image ra registry trong workflow này.

## Health, log và cảnh báo

`GET/HEAD /api/health` probe bốn bảng cần thiết bằng D1 và R2HEAD. Probe key không cần tồn tại; nullObject là kết quả hợp lệ. Fail/timeout2500ms trả503 chung/no-store; POST/PUT/DELETE405. Health không ghi dữ liệu, không trả schema/secret/error detail. Nó không chứng minh mọi migration, mọi audio hoặc khả dụng7ngày.

`HEALTHCHECK_URL=https://<site>/api/health node scripts/check-health.mjs` ghi event timestamp/status/duration và exit1 khi fail. Build config có Worker observability. Pipeline failure có log; cảnh báo liên tục cần operator kết nối monitor/notification và nghiệm thu failure drill. Chưa có alert receipt hoặc uptime window; không tự xác nhận đạt monitoring M5.

## Rollback và dữ liệu

Lưu commit, archive, Sites version/deployment ID trước và sau. Baseline trước đợt làv83/6a25074. Quay lại UI/code bằng commit mới theo lịch sử; giữ lọc DRAFT/cloud-managed chapter và sync protections từv80. Không force-push/reset-hard. Khi rollback code, test snapshot và health. Không hạ dependency đã vá về bản có advisory chỉ để hoàn tác bố cục.

Rollback website không phục hồi password/comment/library/DB/R2 đã thay đổi. Không có migration mới trong đợt rubric này. Backup/restore cần staging drill có dữ liệu và log RTO/RPO; source archive hoặc Docker image không phải backup DB. Chưa có drill để xác nhận restore≤30phút hoặc rollback≤15phút. Giữ source/backendlocal tách biệt, không khởi chạy model inference chỉ để demo public đang nghe audio đã xuất bản.
