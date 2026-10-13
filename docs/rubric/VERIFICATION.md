# Biên bản kiểm tra kỹ thuật

Ngày 13/10/2026, Asia/Bangkok; baseline v83 `6a25074f2765f6e0640089125b4cedc41bc1752c`. Báo cáo ghi kết quả đã chạy trên thay đổi rubric từ baseline này; SHA nộp cuối lấy từ Git/Sites version và CI artifact, không gán SHA baseline cho code mới.

| Kiểm tra đã chạy | Kết quả | Evidence local |
|---|---|---|
| TypeScript strict | PASS | `node node_modules/typescript/bin/tsc --noEmit`, exit0 |
| ESLint cấu hình repository | 0 errors, 0 warnings | `outputs/lint-final.json`; bỏ generated/vendor exceptions đã công bố, không thay thế scanner severity khác |
| Vitest unit/integration/API | 115/115 PASS, 8 files | `outputs/vitest-results.json` |
| V8 core coverage | Lines97,78% (441/451); statements93,27%; branches86,72%; functions96,42% | `coverage/coverage-summary.json`, HTML/LCOV; scope TESTING |
| Chromium E2E | 10/10 PASS; desktop và mobile, không skipped/flaky | `outputs/e2e-results.json`, `playwright-report/`; có MP3 playback/seek/reload thật |
| Sites/Vinext production build | PASS | build helper, 12 routes; unknown static classifications là giới hạn analyzer, không tự xác nhận mọi route static |
| Gitleaks8.30.1 | 0 finding; working tree và 83 commit baseline | `outputs/secrets-working-tree.json`, `outputs/secrets-history.json`; binary/checksum từ official release |
| jscpd4.0.5 | 0,35% dòng trùng, 2 clone/21 dòng trong99 files | `outputs/duplication/jscpd-report.json`; app/components/lib, exclude `features/novels/components/novel-card` vendor |
| npm audit production | 0 advisory | `outputs/dependency-production-audit.json` |
| npm audit cả dev tools | 22 advisory: 7 moderate, 15 high, 0 critical | `outputs/dependency-tools-audit.json`; không gọi kết quả production0 là toàn repository0 |

Raw report được giữ trong outputs/coverage/playwright-report (ignored) và có thể đóng gói vào hồ sơ/CI artifacts. Không commit database, session, runtime token hoặc audio người dùng. File báo cáo cũ v3 có tỷ lệ98,13%; sau vá Vitest4.1.11 dùng remapping mới, **97,78% là số cuối**.

Giới hạn: chưa chạy Docker local vì không có Docker CLI; Docker sẽ được kiểm tra trong CI nếu runner khả dụng. Chưa có minh chứng CD staging tự động, ≥10 lần deploy, xanh≥90% cả kỳ, latency dataset100truyện/1000chương, đồng thời50browser/10phút, uptime7ngày, backup restore/alert drill, model/voice real inference, UAT/SUS người thật hoặc PR review của sinh viên. Không tự xác nhận 100% chức năng đã cam kết hoặc đạt Mức5.
