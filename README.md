# Ghiền Audio — Site hiện tại

Mã nguồn đang chạy tại [Ghiền Audio](https://ghien-audio-moi.merindatyolariwin48b.chatgpt.site), bản công khai **16**, ngày 20/11/2026.

Nhánh **codex/ghien-audio-current** chứa Site mới. Hai nhánh main và codex/site-ui giữ các bản cũ; chưa hợp nhất lịch sử giữa các dự án.

- [Note cập nhật GitHub và giải thích code](docs/github-update-2026-11-20.md)
- [Bản đồ mã nguồn](docs/ARCHITECTURE.md)
- [Báo cáo tối ưu database](docs/review-database-input-2026-11-20.md)
- [Báo cáo Ponytail](docs/review-ponytail-simplification-2026-11-19.md)
- [Quy chuẩn hình ảnh](docs/IMAGE-STANDARDS.md)

## Công nghệ và chức năng

React/App Router qua Vinext và Vite; TypeScript; Tailwind CSS; Cloudflare Workers; D1 và R2. Chức năng chính gồm danh mục/tìm kiếm, theo dõi/thư viện, nghe chương, hồ sơ/bình luận, báo lỗi chương và quản trị truyện/chương.

Studio quản trị hỗ trợ dịch qua Gemini hoặc Groq, tạo giọng qua Azure Speech hoặc Google Cloud TTS. Các dịch vụ này cần cấu hình key riêng ở môi trường server; repository không chứa key.

## Cài và chạy local

Dùng Node.js 24 và npm. Tại thư mục gốc:

```powershell
npm ci
npm run dev
```

Mở địa chỉ localhost do công cụ in ra. D1/R2 local cần schema và dữ liệu local riêng; repository không phải bản sao database hoặc tài khoản production.

Kiểm tra code:

```powershell
npm run typecheck
npm run lint
npm run test:coverage
npm run build
```

Gitleaks 8.30.1 cần nằm trong PATH hoặc chỉ định qua GITLEAKS_BIN trước khi chạy:

```powershell
npm run security:secrets
npm run check
```

Browser E2E dùng database có thể xóa ở .qa/state. Không đổi cấu hình để chạy E2E lên production. Xem playwright.config.ts và scripts/prepare-e2e.mjs trước khi chạy.

## Tìm code

| Thư mục | Nội dung |
| --- | --- |
| app | Trang theo URL và điểm vào API |
| features | UI, quy tắc và server theo từng tính năng |
| components | Giao diện dùng chung |
| shared | API client, hook và cache trình duyệt |
| server | Điều phối HTTP |
| db, drizzle | Schema, binding và lịch sử migrations |
| tests | Unit, integration, API và browser E2E |

Tiến độ đang nghe lưu trên thiết bị; cloud chỉ ghi nhận nghe hết chương. Source có bìa/truyện mẫu do chủ dự án yêu cầu và truyện hiển thị 150 chương chưa có audio; không nhầm chúng với nội dung/audio đã phát hành thật.

## Git và triển khai

Cập nhật GitHub theo yêu cầu riêng hoặc lịch Chủ nhật 21:00 giờ Việt Nam, kèm note code. Triển khai Sites dùng repository nội bộ riêng. Lệnh GitHub push không phải một lần triển khai Site.

Snapshot này không có GitHub Actions workflow. Kết quả kiểm thử nêu trong note là kiểm tra local; không tuyên bố GitHub CI đã chạy.

