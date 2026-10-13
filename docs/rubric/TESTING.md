# Kế hoạch kiểm thử và truy vết

Phạm vi P public, 13/10/2026. Chạy độc lập với tài khoản/mail/DB production. Vitest 4.1.11; Chromium/Playwright 1.55.1; Node 24.19.0. Bốn tầng kiểm thử: unit, integration SQLite/D1, API route thật, browser E2E trên Worker local.

| Bộ test | AC được truy vết | Điều kiện/ca âm, ca biên |
|---|---|---|
| `tests/unit/domain.test.ts` | P-01/P-02, P-05; domain AC | Pagination 0/45/46/NaN, Unicode grapheme, tên 2–16, trạng thái preview/audio, lựa chọn recent, badge và KDF |
| `tests/unit/mail-config.test.ts` | P-06; cấu hình khôi phục | URL HTTPS, gateway/secret/sender sai, timeout/provider response; transport giả lập không gửi email |
| `tests/unit/health.test.ts` | P-16-AC1 | Schema/binding/R2 lỗi, timeout 2500 ms, HEAD không body, không lộ chi tiết |
| `tests/integration/accounts-collections.test.ts` | P-05/P-07/P-08 | Schema thật qua 9 migrations, KDF/session thật, guest import, session revoke, CSRF, giới hạn đăng nhập, ownership hai tài khoản, duplicate/limits/atomic replacement |
| `tests/integration/password-reset.test.ts` | P-06 | Hash token, TTL, một lần/concurrent redemption, sibling/session revoke, delivery capture, fail/retry không gửi mail thật |
| `tests/integration/admin.test.ts` | P-12/P-13/P-14/P-15 | ADMIN/LISTENER/guest, stale revision, audit atomicity, metadata/audio ownership, MP3 signature/size, draft publish, preview import/restore |
| `tests/integration/community.test.ts` | P-09/P-10/P-11 | Bình luận/reply/ownership/stale edit/soft-remove/undo; ảnh hồ sơ/badge và upload invalid |
| `tests/api/routes.test.ts` | P-01/P-02/P-04/P-07/P-08/P-13/P-14/P-16 | Gọi handler thật; bind D1 bằng SQLite, R2 adapter; hidden/draft/orphan media, Range/HEAD, progress clamp, CSRF, sync giữ cloud/overrides, body bounds, error cache |
| E-DISCOVER/E-EMPTY | P-01/P-02/P-16 | Home/search tiếng Việt/detail/tab/no audio/empty/recovery; desktop1440×900 và mobile390×844 |
| E-ACCOUNT/E-FAILURE | P-05/P-12/P-16 | Đăng ký, reload identity, logout, browser cookie403/401, catalogue mất mạng |
| E-PLAYER | P-03/P-04 | Decode MP3 thật, play/pause/seek5s/reload giữ vị trí và không tự phát; fixture im lặng 20s do FFmpeg tạo |

Các nhóm trong bảng được đối chiếu mô tả use case SRS. Mỗi use case có nhiều AC; không khẳng định toàn bộ AC đã có test chỉ từ việc có nhóm test. Ca UAT còn cần người thật: đánh giá giọng đọc/dịch, đúng nội dung/quyền sử dụng, tác vụ theo dõi/thư viện/comment/admin trên tài khoản được cấp, khảo sát SUS và cải tiến đo lại. Chưa có denominator test plan được GVHD ký để xác nhận tỷ lệ tự động hóa rubric.

Coverage include **19 mô-đun `lib/*.ts`** của public nghiệp vụ. Exclude declarations, connector platform scaffolding (`connectors.ts`,`connector-context.ts`) và `preview-novels.ts` dữ liệu mẫu. Không include React components, API catch-all hay backend local trong tỷ lệ này; route và UI được kiểm thử riêng. Giữ mô-đun chưa được test trong denominator, không đổi scope để đạt ngưỡng. V8 v4 dùng AST remapping nên số mới khác số v3; dùng kết quả cuối cùng ở VERIFICATION.

Lệnh chạy: `npm run typecheck`, `npm run lint`, `npm run test:coverage`, `npm run build`, `npx playwright install chromium`, `npm run test:e2e`. E2E **xóa và tạo lại `.qa/state` disposable** rồi seed 3 truyện/1 MP3 ở local placeholder D1/R2. Không dùng `.wrangler/state` dữ liệu dev thường, không dùng cloud. Không để server3011 khác chạy khi test. Fixture MP3 và code test được lưu Git; FFmpeg chỉ dùng để tạo fixture, không cần cài khi chạy lại.

Vitest cấm network thật bằng fetch stub; deferred mail không gọi nhà cung cấp. E2E chặn request ra origin khác loopback, không dùng account thật. SQLite/D1 adapter không chứng minh latency/transaction/service limits của cloud; staging/cloud readiness cần kiểm tra riêng.
