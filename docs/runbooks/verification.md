# Nghiệm thu Ghiền Audio

Cập nhật 2026-10-01 theo lượt kiểm chứng implementation đã chạy trong phiên làm việc. Kết quả dưới đây phân biệt fixture với model/voice thực. Lượt xác nhận cuối ngày 2026-10-01 đã PASS trên nhánh `codex/mvp-vertical-slice`.

## Kết quả đã có

| Kiểm tra | Kết quả lượt đã chạy | Phạm vi / giới hạn |
|---|---|---|
| `npm run typecheck` | PASS | TypeScript root và web |
| `npm run lint` | PASS | ESLint |
| `npm run build` | PASS | Next Node production build; chưa chứng minh Workers runtime |
| `npm test` với TEST_DATABASE_URL | 27 PASS | 7 core, 7 PGlite, 8 TTS contract/streaming (có FFprobe thật), 2 HTTP body limits, 2 storage/provider boundaries, 1 PostgreSQL competing sessions thật |
| `npm run test:e2e` với DB/env/browser test | 4 PASS | 3 browser/player fixtures, 1 API/DB/worker/FFmpeg/local media pipeline với provider fixtures |
| Dịch en/zh và narration tiếng Việt thật | BLOCKED | Chưa cấu hình runtime/model/voice; xem [local-ai-setup.md](local-ai-setup.md) |
| S3/R2/CDN/public hosting | NOT VERIFIED | Chưa service/account smoke hoặc deployment |
| Backup restore/retention/reconciliation | PENDING | Chưa recovery evidence đầy đủ |

Bài PostgreSQL thật kiểm tra hai session claim job khác nhau, stale lease bị fence, duplicate completion chỉ commit một lần và cancellation vô hiệu heartbeat. PGlite bao phủ migrations, rights, edit/approve/QC/publish, retry/progress và regression chặn audio cũ sau text reapproval. Đây chưa là crash drill trên worker production.

Production E2E dùng PostgreSQL và worker process thật, HTTP provider fixture trả text xác định và WAV tone kỹ thuật, FFmpeg tạo MP3 thật. Test xác minh auth/CSRF, import/translate fixture/edit/approve, preview/audio, staging private, QC/publish, public text exclusion, Range, route persistence và resume. Test không xác minh chất lượng dịch, phát âm, license voice hay human listening QC.

Ba test player còn lại dùng catalog/API/WAV fixtures và HTMLAudioElement thật. Mobile test kiểm tra dialog, tốc độ/next, chọn timer và không tràn ngang; không chờ đủ 15 phút để nghiệm thu timer hết hạn.

## Chạy lại

1. Dùng PostgreSQL UTF-8 test riêng. Đặt TEST_DATABASE_URL và DATABASE_URL cùng trỏ tới DB test khi chạy production E2E, SESSION_SECRET riêng tối thiểu 32 ký tự; không dùng DB production.
2. Đặt FFPROBE_PATH đến ffprobe (ví dụ PowerShell: `$env:FFPROBE_PATH = node -p "require('@ffprobe-installer/ffprobe').path"`). Chạy `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
3. Config Playwright chọn Microsoft Edge trên Windows; môi trường khác cần Chromium (cài bằng `npx playwright install chromium` nếu thiếu). Chạy `npm run test:e2e`.
4. Dừng web dev cũ đang trỏ DB khác trước E2E vì config có thể reuse server. APP_URL/PUBLIC_APP_URL trong test là http://127.0.0.1:3000.
5. Kiểm tra skipped: thiếu TEST_DATABASE_URL sẽ skip bài PostgreSQL thật và production E2E, không tương đương toàn bộ 27/4 PASS. Thiếu FFPROBE_PATH sẽ skip thêm bài WAV streaming với FFprobe thật.
6. Production E2E tạo fixture data trong DB test và tone audio; không đưa các dữ liệu này vào catalog thật.

## Thông tin run

| Trường | Giá trị cần ghi |
|---|---|
| Commit/branch | Git revision đã kiểm tra |
| Node/npm/PostgreSQL | Version thực, DB local hay managed |
| Migration version | Migration mới nhất đã áp dụng |
| LLM | Runtime, model, local/cloud routing, license và health |
| TTS | Runtime, voice ID, model, license và health |
| FFmpeg/ffprobe | Version và executable path |
| Storage | Local/S3, private staging, URL delivery mode |
| Sample rights | Nội dung tự tạo hoặc bằng chứng quyền nguồn/dịch/audio |
| Evidence | Log đã lọc secret, test report, screenshot/audio output path |

## Các lớp kiểm tra

### Lượt model thật và Sites — 2026-10-01

### Bản vá điều hướng Sites v2 — 2026-10-01

### UI Sites v3 — 2026-10-01

Source commit `3023bf1c31bff923ca84ded668984c701f0464ac`, version 3 đã triển khai. Sửa font/line clamp cho bìa nhỏ và dấu tiếng Việt, kích thước nút/nhãn mobile, bố trí nút trang truyện, safe-area thanh điều hướng/player, logo mobile thành liên kết, thời lượng dưới 60 giây và khóa cuộn nền khi mở dialog. Header đóng player giữ vị trí khi cuộn; tôn trọng reduced motion; hiện nút phát trên thiết bị không hover.

Lint, typecheck và build PASS. Kiểm tra UI ở 320×640, 390×844 và desktop 1280×800; không tràn ngang ở trang truyện/dialog đã đo, đóng player phục hồi cuộn body, chọn tốc độ hoạt động. Kiểm tra bản public hiển thị đúng 27 giây và các nút nghe/theo dõi/đã lưu. Chưa coi đây là accessibility audit đầy đủ hoặc kiểm thử mọi thiết bị.

Người dùng phát hiện Link không chuyển trang. Kiểm thử mở URL trực tiếp trước đó đã bỏ sót lỗi này. Tái hiện trong tab Codex: `TypeError: e is not a function`, kèm lỗi RSC prefetch. Bản build Vinext/Vite mất named exports của namespace import động trong shim Link. Vite transform chuyển các namespace import tương đối của shim này sang static imports, giữ nguyên client navigation và player; không thay bằng reload toàn trang.

Sites source commit `3c744d56c6c0994cdc7f874fc8b9a41dd9f4542a`, version 2, triển khai thành công. Typecheck, lint và build đã qua. Đã bấm thực tế trên cloud: Trang chủ → Lịch sử → Tìm kiếm → gửi `ngon den` → mở truyện → Lưu vào thư viện → Thư viện hiển thị truyện. Không còn lỗi Link ở bundle mới. Local production preview xác nhận audio tiếp tục tiến khi bấm chuyển route. Cần giữ các bước click này trong regression, không thay bằng `goto()` từng URL. Workaround có guard và phải đánh giá lại khi nâng cấp Vinext.

Đã chạy trên Windows, RAM 32 GB, GTX 1660 Ti: Ollama 0.34.2 / Qwen2.5 7B (alias `ghien-qwen`, context 8192) và VieNeu-TTS 3.8.3 v3 Turbo ONNX CPU, giọng Mai Anh. Nội dung mẫu tự sáng tác: **Ngọn đèn bên bến sông**; novel `a5f7433a-40df-49cf-b72b-ebcb9cccdc91`, chapter `eea0c708-8663-4403-a02d-d49ab5b31dfb`.

- Dịch EN→VI thật hoàn tất khoảng 72 giây, đã soát/sửa văn bản và lưu revision trước TTS.
- MP3 thật: 27.408 giây theo pipeline, 164685 byte. Đã duyệt bằng kiểm tra kỹ thuật và xuất bản mẫu; chưa có xác nhận nghe chủ quan của người dùng, chưa coi là human listening QC.
- Browser Edge phát MP3 thật: thời gian tiến qua 1 giây, media error null; đăng nhập admin trên production build local thành công.
- Bản Sites local dùng D1/R2: đồng bộ 1 chương, range `bytes=0-99` trả 206 / 100 byte; lưu và khôi phục vị trí 12 giây; khách khác không thấy lịch sử; theo dõi truyện được lưu; sync thiếu khóa trả 401.
- Sites version 1 triển khai thành công; đã chuyển public theo yêu cầu người dùng và đồng bộ truyện mẫu vào D1/R2 cloud. Edge không đăng nhập xác nhận phát audio thật, lưu/khôi phục tiến độ sau reload, lưu thư viện và theo dõi (mỗi loại 1 truyện), tìm không dấu `ngon den`, thể loại và trang mobile 390 px không tràn ngang. Không có page error hoặc HTTP lỗi trong lượt phát/lưu tiến độ. GitHub Actions ở commit `a97710d` đều thành công.
- Chưa kiểm thử ZH→VI thật, chưa làm backup/restore drill; T30 chưa đánh hoàn tất toàn bộ.

- [x] Typecheck, lint và Node production build ở lượt đã chạy.
- [x] Core/PGlite/provider-storage tests và PostgreSQL competing sessions thật.
- [x] Production fixture E2E: API/worker/FFmpeg/local media, auth/CSRF/staging private/public text exclusion.
- [x] Browser fixture tests: play/seek/speed/next, route persistence/reload/resume, mobile dialog và overflow.
- [ ] Dịch en/zh và narration tiếng Việt thật; human listening QC.
- [ ] Volume/autonext/sleep expiry/offline behavior đầy đủ trên thiết bị thật.
- [ ] Full keyboard/focus/contrast accessibility audit.
- [ ] Backup/restore DB/audio checksum và worker crash recovery drill.
- [ ] Cloud runtime/S3/CDN smoke, quota và rollback.

## 24 bước chấp nhận vertical slice

Bảng này là acceptance cho lần chạy bằng model/voice thật. Pipeline fixture đã kiểm tra các kết nối tương ứng nhưng T30 vẫn BLOCKED; chưa coi 24 bước này đã hoàn tất production.

| # | Thao tác | Bằng chứng mong đợi |
|---|---|---|
| 1 | Admin đăng nhập | Session hợp lệ, logout/revoke hoạt động |
| 2 | Tạo Novel | ID/slug và rights metadata lưu trong DB |
| 3 | Chọn en hoặc zh | source_language đúng, không schema riêng |
| 4 | Import raw chapter | Source hash/version và chapter number |
| 5 | Tạo translation job | QUEUED, idempotency key |
| 6 | Local worker nhận | Claim owner/token, heartbeat |
| 7 | Dịch tiếng Việt | Output model thật, prompt/model provenance |
| 8 | Editor sửa | Text revision mới, không mất raw |
| 9 | Approve text | Approved actor/time/hash |
| 10 | Mở TTS Studio | Text đúng revision |
| 11 | Chọn voice | Voice thật có language/license phù hợp |
| 12 | Generate preview | File audio thực nghe được |
| 13 | Generate segments | Nhiều segment, thứ tự đúng, cache hits ghi nhận |
| 14 | FFmpeg final | Codec/duration/loudness/bytes/checksum |
| 15 | Upload | Deterministic versioned key, staging private |
| 16 | Audio QC | Metadata pass và human nghe xác nhận |
| 17 | Publish | Server invariants pass, publication pointer đúng |
| 18 | Public Novel | Chỉ public metadata, không source/final text |
| 19 | Novel detail | Chapter list và duration chính xác |
| 20 | Play | User gesture kích hoạt player |
| 21 | Audio phát | Media events/time tiến, không fixture tone |
| 22 | Chuyển route | Audio element/time không reset |
| 23 | Lưu progress | Owner/chapter/audio/time đúng |
| 24 | Quay lại Continue | Resume đúng chương/vị trí |

## Recovery drill

Ngắt worker giữa một segment rồi khởi động lại; job phải reclaim sau lease và giữ segments đã xong. Gửi duplicate enqueue; không có duplicate result. Chạy hai workers, làm lease worker A hết và B claim, rồi thử A commit: bị từ chối. Sửa text trong lúc dịch/audio chạy: kết quả cũ không thành approved/published version mới. Đổi một pronunciation rule: chỉ các segment chịu ảnh hưởng stale. Takedown truyện đã publish: catalog và media delivery không tiếp tục công khai ngoài cache policy đã định.

Không chạy drill phá dữ liệu trên production; dùng DB/object namespace riêng và sample có quyền sử dụng. Nếu prerequisite thiếu, ghi BLOCKED cùng prerequisite thay vì dùng mock rồi đánh PASS cho luồng thật.
