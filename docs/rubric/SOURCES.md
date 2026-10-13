# Tài liệu kỹ thuật đã tham khảo

Đọc13/10/2026, nguồn tiếng Anh chính thức. Bảng chỉ ghi nội dung đã vận dụng trong đợt kỹ thuật; sinh viên phải tự đọc, giải thích và trích dẫn nhất quán trong luận văn. Có≥5 link không tự chứng minh TC4 đạtM5.

| Nguồn | Vận dụng và giới hạn |
|---|---|
| [Cloudflare D1Database](https://developers.cloudflare.com/d1/worker-api/d1-database/) | prepare/bind và batch tuần tự có transaction rollback khi statement lỗi; adapter SQLite test batch nguyên tử. Không suy latency/Cloudflare limits từ SQLitelocal |
| [Cloudflare R2 Workers API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/) | head/get/range và object metadata; healthR2 dùngHEAD, media/tests kiểm tra Range. Adapter không thay test storagecloud thật |
| [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) | Kiểm tra opaque session, cookieHttpOnly/Secure/SameSite, revoke session; các ca CSRF/ownership và không lộ token. Không phải chứng nhận penetration test |
| [MDN HTMLMediaElement](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement) | paused/currentTime/duration; E2E kiểm tra native MP3play/pause/seek/reload, không dùng stateUI làm bằng chứng audio đã phát |
| [GitHub Actions secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets) | Staging token ở secrets/env, không trong Git/argv; biến cấu hình tách riêng; thiếu secret thì adapter không deploy |
| [Vitest coverage](https://vitest.dev/guide/coverage.html) | V8 remapping, include/exclude công bố và threshold; báo cáo cuối v4 thay số v3. Không dùng coverage để chứng minh UAT/qualityvoice |
| [Gitleaks8.30.1](https://github.com/gitleaks/gitleaks/releases/tag/v8.30.1) | Binary chính thức và checksum; quét workingtree/history, reportredacted |

Advisory/patch provenance nằm trong raw npm audit; ví dụ [Next ImageResponse](https://github.com/advisories/GHSA-vcvr-r3jv-pc5j), [Sharp librsvg](https://github.com/advisories/GHSA-wq5f-xc86-pv6w), [Playwright TLS](https://github.com/advisories/GHSA-7mvr-c777-76hp). Patch được xác minh thêm qua npm registry và kiểm thử tương thích, không khẳng định mọi advisory đều exploitable trong deployment này.
