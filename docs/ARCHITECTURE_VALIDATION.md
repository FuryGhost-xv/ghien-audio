# Kiểm tra refactor theo tính năng — 2026-10-14

Bản refactor dựa trên commit 2519bc7a24d8e9aea03ff02e0bc76c015d80808a. Các kết quả dưới đây được ghi nhận trên bản local trước khi công bố; chủ dự án đã yêu cầu cập nhật GitHub và triển khai ngày 2026-10-14. Sơ đồ và vị trí sửa code: [ARCHITECTURE.md](ARCHITECTURE.md).

- Trước refactor: typecheck và 115 tests đạt.
- Sau refactor: typecheck, lint và build Vinext đạt.
- 115 unit/integration/API tests đạt; coverage statement 90,10%, branch 83,48%. Phạm vi coverage chuyển theo vị trí server/domain mới và bổ sung API dispatcher/handlers, không giảm ngưỡng.
- 10 Playwright browser tests đạt trên desktop và mobile: tìm kiếm/chi tiết, empty/error states, đăng ký/session/đăng xuất/quyền admin, audio phát/pause/seek/tiếp tục sau reload. Database QA riêng, không gọi dịch vụ ngoài.
- scripts/test-compact-database.mjs đạt: bảo toàn dữ liệu, scope auth, thư viện, completion idempotence, cascade và 10 bảng.
- quality:duplication đạt ngưỡng dưới 3%; vẫn có ba đoạn giống nhau nhỏ trong UI.
- security:secrets đạt trên working tree và lịch sử.
- Kiểm tra graph runtime của 170 module không phát hiện vòng import.
- Thử lint trong bộ nhớ: browser import D1/server và server import React đều bị chặn. Client bundle không chứa các marker secret publisher/mail hoặc password hash.

Schema, migration đã phát hành, CSS, layout và hosting manifest không đổi. Không kiểm thử gửi email thật hay truy cập dữ liệu production trong lượt này.
