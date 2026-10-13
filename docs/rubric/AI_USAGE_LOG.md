# Nhật ký sử dụng AI — đợt rubric

Ngày13/10/2026; công cụ Codex với agent hỗ trợ. Prompt người dùng: đọc Google Doc và làm theo đúng tuyệt đối cho web Ghiền Audio; sau đó “tiếp tục”. Không có cam kết “không sử dụng AI”.

| Phạm vi | AI đã sinh/sửa | Kiểm soát đã thực hiện | Phần sinh viên sửa/giải thích |
|---|---|---|---|
| Yêu cầu/thiết kế | SRS, SDD, convention/nợ, ma trận ngưỡng/12hồ sơ, biểu mẫu và defense | Đọc toàn rubric, đối chiếu publiccloud và scaffoldlocal riêng; không tự tạo khảo sát/chữ ký/history | CHƯA CÓ MINH CHỨNG sinh viên review/giải thích; phải ghi tên, ngày, thay đổi, commit thật |
| Sản phẩm | Health module/route, password accessible name, hook/unused lint fixes | Unit/API health, strict typecheck/lint, build và E2E regression | CHƯA REVIEW BỞI SINH VIÊN |
| QA | Vitest/D1SQLite/R2 adapters và115test, E2E10test/MP3 fixture | No external mail/network; local disposable DB; coverage include scope công bố; sửa fixture/type/cookie errors theo run | CHƯA REVIEW BỞI SINH VIÊN |
| Vận hành | Workflow, Docker demo, staging adapter, Gitleaks/health scripts, reports | Scan secret/history, checksum Gitleaks, npm audit, giữ audience Sitespublic/không dùng staging để đổi production | Docker/CD/log-alert drill CHƯA NGHIỆM THU |

Các sai sót của output AI đã thấy và sửa trong đợt này: QA-01 revision fixture, QA-02 typing JSON/union, QA-03 cookie context. Chi tiết ở DEFECTS. Lỗi nguồn v83/dependency không tự được gán là lỗi do AI tạo nếu chưa có attribution thật. Không khai đủ5 lỗi/ảo giác do sinh viên phát hiện; yêu cầu đó còn thiếu.

Prompt chính của các tác vụ hỗ trợ: (1) đối chiếu đúng rubric, không tạo bằng chứng; (2) đặc tả/thiết kế bám code thực và phân biệt local/public; (3) viết unit/integration/API/E2E an toànlocal, không sửa product để làm test xanh. Commit cuối tra từ lịch sử Git của version rubric; nguồn trước đợt là v83. Không có claim≥90% PR review/commit theo tuần hoặc sinh viên giải thích100% năm vị trí.

Checklist người thật trước nộp: đọc source/diff, giải thích ít nhất5 vị trí bất kỳ, đối chiếu tài liệu chính thức, kiểm tra license/nguồn dữ liệu, đọc report và limits, ghi sửa đổi tự làm qua commit/PR và nhật ký theo tuần. Không đưa secret/token/session/password hoặc dữ liệu người dùng vào prompt/hồ sơ.
