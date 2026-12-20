# Cập nhật GitHub Ghiền Audio

Đưa mã nguồn Ghiền Audio v64 (`acdd579`) lên nhánh `codex/ghien-audio-current`. Đầu nhánh dùng để đối chiếu là `d61e1ca` (bản đồng bộ v59). Hai lịch sử có tổ tiên chung `09115f8`. Áp dụng phần chênh lệch đã kiểm tra và giữ các thay đổi riêng đã có trên nhánh GitHub.

## 1. Hòa giải hai tệp kiểm thử

Trong [full-coverage.spec.ts](../tests/e2e/full-coverage.spec.ts) và [production-local.spec.ts](../tests/e2e/production-local.spec.ts), hai phía cùng chuyển sang form một chương có nhiều giọng. Khác biệt nằm ở vùng tìm nút và ô nhập. Ví dụ ở tệp kiểm thử tổng hợp, bản nguồn gọi nút thêm giọng từ cả hộp thoại.

```ts
await editor.getByRole('button', { name: 'Thêm giọng đọc', exact: true }).click();
await editor.getByLabel('Tên giọng đọc', { exact: true }).fill('Giọng đọc QA');
await editor.getByRole('region', { name: 'Giọng đọc' }).locator('input[type="file"]').setInputFiles('tests/fixtures/silence.mp3');
```

Sau hòa giải, cả ba thao tác cùng giới hạn trong vùng Giọng đọc. Ca xưởng audio dùng cùng vùng rồi chọn tệp MP3 vừa tải về trong bài kiểm thử.

```ts
const voices = editor.getByRole('region', { name: 'Giọng đọc', exact: true });
await voices.getByRole('button', { name: 'Thêm giọng đọc', exact: true }).click();
await voices.getByLabel('Tên giọng đọc', { exact: true }).fill('Giọng kiểm thử');
await voices.locator('input[type=file]').setInputFiles('tests/fixtures/silence.mp3');
```

Giữ các kiểm tra mới cho `.comment-text`, cấu hình SpeechifyAI và việc tải MP3 từ bản nháp còn mã giọng cũ. Hai xung đột chỉ nằm trong test. Phần xử lý đăng chương của ứng dụng lấy từ nguồn v64.

## 2. Chuẩn hóa dữ liệu

Trước đây bình luận dùng `body` trong dữ liệu và API, trạng thái ẩn hiện ở `novels.visible`, mục thư viện ở `reader_items`. Bốn migration giữ các bản ghi hiện có và đổi các tên đó. `novels.name` là cột sinh từ `data.title` nên thao tác đổi tên vẫn chỉ ghi tiêu đề ở một chỗ.

```sql
ALTER TABLE comments RENAME COLUMN body TO comment;
ALTER TABLE novels ADD COLUMN name TEXT GENERATED ALWAYS AS (json_extract(data, '$.title')) VIRTUAL;
ALTER TABLE novels RENAME COLUMN visible TO status;
ALTER TABLE reader_items RENAME TO collection_items;
```

Đường dẫn [migration](../drizzle), [schema](../db/schema.ts), [API bình luận](../features/comments/server/comments.ts) và [truy vấn bộ sưu tập](../features/library/server/collections.ts). API, điều kiện đọc media, dữ liệu kiểm thử và giao diện dùng các tên tương ứng. `novels.status` vẫn lưu 0 hoặc 1, khác trạng thái phát hành truyện trong `data.status`.

## 3. Đánh giá truyện

Trước đây trang chi tiết chưa có ô đánh giá. [Migration điểm sao](../drizzle/0023_novel_ratings.sql) tạo khóa chính `(novel_id, user_id)` và giới hạn điểm nguyên từ 1 đến 5. [API truyện](../features/novels/server/routes.ts) ghi hoặc cập nhật điểm rồi lấy tổng hợp trong cùng batch.

```sql
ON CONFLICT(novel_id, user_id) DO UPDATE SET score = excluded.score
```

[Ô đánh giá](../features/novels/components/novel-rating.tsx) xem trước khi rê chuột và gửi yêu cầu khi bấm. Người dùng đã đăng nhập đổi điểm bằng cách cập nhật cùng hàng. Số lượt dựa trên số hàng nên giữ nguyên khi chấm lại.

## 4. SpeechifyAI là dịch vụ tạo giọng

Trước đây xưởng có bộ chọn Azure Speech, Google WaveNet, Gemini TTS và SpeechifyAI. [Danh sách giọng](../features/production/types.ts) hiện dùng bốn giọng SpeechifyAI. Server loại các giọng và thao tác nghe mẫu Gemini cũ trước khi gọi dịch vụ.

```ts
const speechConfig = { speechifyApiKey: env.SPEECHIFY_API_KEY?.trim() };
const voiceProviders = { speechify: Boolean(speechConfig.speechifyApiKey) };
```

[Xưởng audio](../features/production/components/studio.tsx), [API](../features/production/server/routes.ts) và [adapter SpeechifyAI](../features/production/server/speech.ts) dùng cùng danh sách giọng. Audio đã tạo ở bản nháp vẫn tải được. Khi tạo mới, chỉ nối các đoạn dở có cùng văn bản và giọng. Gemini và Qwen qua Groq vẫn dùng cho dịch. Thiết lập chọn model Gemini của môi trường đang chạy nằm ngoài cây mã của commit.

## 5. Rà soát và kiểm thử

Bản ứng dụng và migration đối chiếu với nguồn v64. Giữ README, lịch sử và các bài kiểm thử riêng trên GitHub. Đổi liên kết mã trong các ghi chú mới sang đường dẫn tương đối. Đối chiếu lại phần khác biệt ở hai tệp kiểm thử và bảo toàn nhánh GitHub hiện tại bằng commit nối tiếp.

- `npm run typecheck`, `npm run lint` và `git diff --cached --check` đạt.
- `npm test` đạt 355/355 ca trong 31 tệp.
- Build bằng helper Sites đạt. `node scripts/test-compact-database.mjs` kiểm tra giữ dữ liệu và 15 bảng ứng dụng. `node scripts/test-speech-workerd.mjs` kiểm tra PCM, giọng đã gỡ và chuyển hướng bằng dữ liệu giả lập.
- Playwright desktop và mobile đạt 80 ca, bỏ qua 6 ca theo điều kiện của từng thiết bị, 0 thất bại. Hai luồng tải MP3 ở bài quản trị và xưởng audio đều đạt trên cả hai kích thước màn hình.
- Gitleaks 8.30.1 quét cây mã và lịch sử không phát hiện khóa bị lộ.

Các ca trình duyệt chạy Chrome với database QA cục bộ, mỗi nhóm dùng trạng thái mới. Không đưa bí mật, database, dữ liệu tài khoản, tệp QA, bản build hoặc dependency đã cài vào GitHub.
