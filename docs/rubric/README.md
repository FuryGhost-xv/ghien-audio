# Hồ sơ rubric Ghiền Audio

Nguồn: [rubric của môn CNPM](https://docs.google.com/document/d/17evZf7TPiTJqw-4n0xH_9l0PQuXZAKcc/edit), đọc đầy đủ ngày 13/10/2026. Mục tiêu chuẩn bị là Mức 5. Hồ sơ và code không tự xác nhận điểm, chữ ký hoặc dữ liệu thực nghiệm.

1. [Ma trận TC1–TC6, G1–G10, V0–V4 và 12 hồ sơ](COMPLIANCE.md).
2. [SRS: use case, acceptance criteria, business rules, dictionary, NFR](SRS.md).
3. [SDD: context, nghiệp vụ, component, ERD, sequence, deployment](SDD.md).
4. [Coding convention và nợ kỹ thuật](ENGINEERING.md).
5. [Kế hoạch kiểm thử và truy vết](TESTING.md), [kết quả kỹ thuật đã đo](VERIFICATION.md).
6. [Nhật ký AI của đợt này](AI_USAGE_LOG.md), [báo cáo defect và hạn chế](DEFECTS.md).
7. [CI/CD, Docker, vận hành và rollback](OPERATIONS.md).
8. [Biểu mẫu hồ sơ cần người thật](HUMAN_EVIDENCE.md), [báo cáo và bảo vệ](DEFENSE.md), [tài liệu kỹ thuật đã tham khảo](SOURCES.md).

Chưa nhận tên/MSSV, lịch học kỳ, phiếu đề tài được duyệt, cam kết đã ký trước mốc 50%, sổ tuần, khảo sát và thực nghiệm người dùng. Không hồi tố hoặc điền thay các minh chứng này. CI/CD staging tự động cần tài nguyên/secret riêng; số run xanh và số deploy lấy từ log thật.

Public và local là hai codebase riêng. Các kết quả kiểm thử ở đây áp dụng public Worker/D1/R2; chưa nghiệm thu model/voice/LLM/TTS/PostgreSQL của backend local.
