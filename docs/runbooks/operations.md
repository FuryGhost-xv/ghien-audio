# Vận hành local và chuẩn bị cloud

Tài liệu này bổ sung README hướng dẫn lệnh thực tế. Architecture và quota sources nằm ở `docs/architecture/overview.md`. Phân biệt local validation, fixture testing và public deployment.

## Trạng thái và lệnh hiện có

Đã có implementation và helper scripts, cập nhật 2026-10-01. Dùng `npm run db:local`, `npm run db:migrate`, `npm run admin:create`, `npm run voice:add -- <runtime-voice-id> "Tên giọng"`, `npm run dev`, `npm run worker`, `npm run check` và `npm run test:e2e`. `check` không gồm Playwright. Lượt đã chạy có 27 Vitest và 4 Playwright PASS với LLM/TTS fixtures; phạm vi ở [verification.md](verification.md). Model/voice thực chưa cấu hình; làm theo [local-ai-setup.md](local-ai-setup.md).

Remote private `FuryGhost-xv/ghien-audio` có starter Vite được giữ tại `legacy/vite-starter` trong lịch sử mới. Nhánh triển khai `codex/mvp-vertical-slice`; xem PR và trạng thái CI trên GitHub. Không reset/force-push để biến remote thành repository trống.

## Trước phiên production

Đọc env example và xác minh DATABASE_URL, APP_URL/PUBLIC_APP_URL, model endpoint/model ID, voice library, storage root và executable FFmpeg. Không in token/password/connection URL vào log. Mặc định hai cờ paid false. LLM/TTS chỉ bind loopback hoặc mạng operator kiểm soát; không mở model service công khai. Kiểm tra runtime đang dùng model local, vì gateway mang tên local vẫn có thể forward cloud.

Mở PostgreSQL, chạy migrations và bootstrap admin theo README, rồi web và worker. Health check phải xác nhận model/voice thật. Nếu local service chưa có, web vẫn phải hiển thị trạng thái rõ; không dùng echo translation hoặc audio tone làm kết quả production. Khi worker offline, job queued được giữ trong DB.

Chạy production theo phiên; khi queue rỗng ngừng hoặc backoff polling đủ để managed DB scale-to-zero. Xem quota compute/network trước batch lớn. Không đổi env giá/budget trong khi có job paid chưa reconcile.

## Khi job thất bại

Lấy job ID, error code, attempt và heartbeat từ Jobs/logs, tránh copy full raw text hoặc credentials. Phân loại lỗi temporary (timeout, local service restart) và permanent (voice disabled, invalid text, missing rights, provider blocked). Retry chỉ khi input/version vẫn hợp lệ. Không update status bằng SQL tùy ý để bỏ qua approval/QC. Reclaim stale bằng queue API; không để hai process tự ghi chung final file không có claim token.

Nếu upload xong nhưng commit lỗi, để reconciliation kiểm tra checksum/reference trước dọn orphan. Đừng xóa object published trong khi sửa queue. Nếu sửa một segment, regenerate segment đó và rebuild final version, sau đó nghe QC lại các đoạn nối.

## Backup và restore

Sao lưu PostgreSQL và metadata trước migration; lưu ngoài Git, mã hóa nếu có dữ liệu nhạy cảm. Object backup phải gồm published file đúng version và checksum; DB dump không chứa audio binary. Giữ tối thiểu bản đang publish và bản rollback theo dung lượng đã tính. Retention tùy operator quyết định theo recovery needs/quota, không auto-delete không có kế hoạch.

Restore vào DB/object namespace riêng, migrate đúng version, xác minh truyện/chương/progress và phát audio với checksum. Ghi thời gian phục hồi thực để quyết định RTO/RPO, không tự đặt SLA giả. Chỉ xóa WAV tạm sau QC/backup và hết thời gian cần sửa.

## Public launch

Provision tài khoản do operator sở hữu, kiểm tra terms/commercial eligibility/quotas trực tiếp. Next Node build pass không đủ cho Workers: preview workerd và benchmark CPU/auth/DB trước. Nếu Free không đạt, dùng static catalog/API nhẹ đã kiểm thử hoặc duyệt phương án low-cost; không tự bật paid. Cloud web phải dùng remote object storage, không trông chờ filesystem persistent.

R2 production dùng custom domain và cache key versioned. Staging chưa publish phải private. Test GET/HEAD/Range/seek/CORS/TLS, expired signed preview, unpublished denial và takedown behavior. Giới hạn log/backup/build/artifact retention theo quota; các allowance có thể thay đổi. Credentials CI/deployment là secrets, không commit.

## Theo dõi quota

Mỗi batch xem catalog GB, version/staging overhead, class A/B requests, DB storage/index/log, DB CU-hours/network và web requests/CPU/errors. Dự báo cuối kỳ từ tốc độ dùng gần đây; headroom dựa trên tốc độ tăng và thời gian cần giảm tải/migrate. Billing alerts không bảo đảm hard spending cap. Hết Neon Free compute có thể làm public API unavailable; tận dụng cache static chỉ khi kiểm tra không lộ dữ liệu riêng.

## Quyền nội dung và gỡ bỏ

Lưu source/rights/license/attribution và bằng chứng trước publish. Takedown phải chặn catalog lẫn URL delivery, purge cache cần thiết, giữ audit và liên kết phiên bản. Không scrape hoặc bypass DRM/paywall/auth/anti-bot. Kiểm tra quyền voice/model và quyền thương mại riêng với quyền sử dụng văn bản.

Implementation S3 hiện kiểm tra quyền tại `/api/media` rồi redirect sang signed URL có hiệu lực tối đa 3.600 giây. Takedown chặn cấp URL mới; URL đã cấp có thể còn dùng được đến khi hết hạn. Khi cần thu hồi ngay, operator phải gỡ/quarantine object và purge cache theo dịch vụ, rồi kiểm tra lại URL cũ. Chưa nghiệm thu quy trình thu hồi trên cloud.
