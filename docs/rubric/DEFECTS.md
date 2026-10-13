# Defect và hạn chế

| ID | Vấn đề được quan sát | Trạng thái và bằng chứng |
|---|---|---|
| Q-01 | Health v83 chỉ trả ok khi lấy binding, không kiểm tra readiness | FIXED: probe schema/D1/R2, timeout, HEAD, no-store; U-HEALTH/A-STATUS PASS |
| Q-02 | Tên truy cập ô mật khẩu gộp cả chữ nút Hiện/Ẩn | FIXED: aria-label riêng; E-ACCOUNT desktop/mobile PASS |
| Q-03 | Warning unused và thiếu hook dependencies trong app | FIXED: bỏ unused, callback dependency đầy đủ, giữ reload đổi identity; linter0/0 |
| Q-04 | Dependency Next16.3.4, Sharp0.35.4, Playwright1.55.0 có advisory | FIXED: Next/eslint16.3.8, Sharp0.35.5, Playwright1.55.1; production audit0, build/E2E PASS |
| Q-05 | Bộ QA ban đầu dùng Vitest3.2.4 và tinypool có critical advisory | FIXED: Vitest/coverage4.1.11; critical toàn dependency tree0, 115 tests PASS |
| QA-01 | Test AI viết giả định revision fixture1 trong khi default migration0 | FIXED test fixture: seed revision1 rõ ràng; I-ADMIN/I-CHAPTER PASS; không sửa cơ chế conflict của sản phẩm |
| QA-02 | Test API TypeScript coi JSON unknown là data đã có kiểu; union chưa narrow | FIXED test annotations/narrowing; strict tsc PASS; không nới strict hoặc loại test khỏi compiler |
| QA-03 | Playwright APIRequestContext trên HTTP không gửi secure cookie như browser | FIXED test: kiểm tra403 qua browser fetch cùng session; logout401; E-ACCOUNT PASS |
| Q-06 | 22 advisory còn lại của development/build tools (15 high/7 moderate) | OPEN: không chạy UI/dev server ngoài loopback; giữ raw audit và triage/upgrade có regression, không force downgrade framework. Production dependency audit0 không đóng nợ này |

Đây là defect ledger của đợt kiểm tra, không chứng nhận không còn bug toàn sản phẩm. Nợ nghiệp vụ/hạ tầng dài hạn nằm trong ENGINEERING; quyền/QC nội dung, searchLIMIT200, metadata duration và các mục chưa đo vẫn OPEN đến khi có nghiệm thu tương ứng.
