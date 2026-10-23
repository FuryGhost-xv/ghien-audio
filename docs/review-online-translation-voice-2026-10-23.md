# Báo cáo code: dịch thuật và lồng giọng online

> Bản ghi lịch sử của lần triển khai đầu. Phần OpenAI đã được thay bằng Qwen và CosyVoice trong `review-qwen-cosyvoice-2026-10-23.md`.

Ngày: 23/10/2026  
Phạm vi: Site `ghien-audio-fresh-20261022`  
Trạng thái review: đã tự review toàn bộ diff của tính năng; không phát hiện lỗi nghiêm trọng còn mở.

## Kết quả sử dụng

Quản trị viên có thêm tab **Dịch & lồng giọng** trong `/admin` với luồng:

1. Chọn truyện, số chương, ngôn ngữ nguồn và dán nội dung.
2. Dịch toàn bộ chương sang tiếng Việt.
3. Sửa bản dịch và chọn giọng/cách đọc.
4. Tạo audio, nghe thử và phát hành.

Mỗi yêu cầu chỉ xử lý một đoạn. Kết quả từng đoạn được lưu ngay vào D1/R2, nên có thể tiếp tục sau khi trang bị đóng hoặc mạng gián đoạn. API key chỉ đọc từ biến môi trường của Worker và không được gửi xuống trình duyệt hay lưu trong database.

## Vị trí và công dụng

| Vị trí | Công dụng |
|---|---|
| `features/production/components/studio.tsx` | Giao diện xưởng nội dung cho quản trị viên. |
| `features/production/server/routes.ts` | API quản trị, kiểm tra đăng nhập ADMIN và same-origin. |
| `features/production/server/openai.ts` | Gọi OpenAI Responses để dịch và Audio Speech để tạo PCM. |
| `features/production/server/studio.ts` | Điều phối trạng thái, lưu từng đoạn, ghép WAV và phát hành chương. |
| `features/production/domain/text-chunks.ts` | Chia văn bản theo giới hạn, giữ đoạn văn và tạo header WAV. |
| `features/production/types.ts` | Kiểu dữ liệu dùng chung giữa API và giao diện. |
| `drizzle/0014_online_production_studio.sql` | Thêm ba bảng gọn cho dự án, đoạn dịch và đoạn audio. |
| `features/admin/components/admin.tsx` | Thêm tab Dịch & lồng giọng. |
| `features/admin/server/admin-chapters.ts` | Cho phép chương do hệ thống tạo dùng WAV bên cạnh MP3. |
| `features/novels/server/media.ts` | Trả đúng MIME cho WAV khi người nghe phát chương. |
| `.env.example`, `cloudflare-env.d.ts` | Khai báo API key và tên model ở môi trường server. |

## Code chính và cách chạy

### 1. API key ở server

`features/production/server/openai.ts`

```ts
if (!config.apiKey) {
  throw new HttpError('Chưa cấu hình OpenAI API cho website.', 409);
}
const response = await fetch('https://api.openai.com/v1/' + path, {
  method: 'POST',
  headers: {
    Authorization: 'Bearer ' + config.apiKey,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify(body),
});
```

Công dụng: chặn xử lý khi Site chưa có khóa; khóa chỉ nằm trong biến môi trường Worker. Trình duyệt chỉ gọi API nội bộ `/api/admin/production`.

### 2. Chia nhỏ và tiếp tục công việc

`features/production/server/studio.ts`

```ts
const chunk = await db.prepare(
  "SELECT position,source_text FROM production_chunks " +
  "WHERE project_id=? AND status='PENDING' ORDER BY position LIMIT 1",
).bind(projectId).first();

const translated = await translateToVietnamese(
  config,
  chunk.source_text,
  project.sourceLanguage,
);
```

Công dụng: mỗi HTTP request dịch đúng một đoạn. Đoạn đã xong có trạng thái `DONE`; lần sau tiếp tục đoạn `PENDING` kế tiếp. Cách này tránh giữ một request dài cho cả chương.

### 3. Biên tập trước khi tạo giọng

`features/production/components/studio.tsx`

```tsx
<textarea
  rows={18}
  value={translated}
  maxLength={30000}
  onChange={event => setTranslated(event.target.value)}
/>
<select value={voice} onChange={event => setVoice(event.target.value)}>
  {productionVoices.map(item => (
    <option key={item.id} value={item.id}>{item.label}</option>
  ))}
</select>
```

Công dụng: quản trị viên sửa tên riêng, câu chữ và chọn giọng trước khi phát sinh chi phí tạo audio.

### 4. Ghép PCM thành WAV mà không giữ toàn bộ audio trong bộ nhớ

`features/production/server/studio.ts`

```ts
const stream = new FixedLengthStream(total + 44);
const writer = stream.writable.getWriter();
await writer.write(createWaveHeader(total));
for (const row of rows.results) {
  const object = await audio.get(row.audio_key);
  // Đọc và ghi tuần tự từng phần vào WAV cuối.
}
await audio.put(key, stream.readable, {
  httpMetadata: { contentType: 'audio/wav' },
});
```

Công dụng: ghép audio theo luồng để giảm bộ nhớ Worker. Sau khi ghép thành công, các tệp PCM tạm được xóa khỏi R2; chỉ giữ WAV cuối.

### 5. Phát hành qua cơ chế chương sẵn có

`features/production/server/studio.ts`

```ts
await chapterManagement(db, audio, user, project.novelId, 'POST', {
  id: project.chapterId,
  revision: novel.revision,
  number: project.chapterNumber,
  title: project.title,
  published: true,
  audioKey: stored.audio_key,
  durationSeconds: project.durationSeconds,
});
```

Công dụng: dùng lại kiểm tra số chương, revision, audit và cập nhật tổng chương hiện có. Không tạo thêm một luồng phát hành song song.

## Database

Ba bảng mới có nhiệm vụ riêng:

- `production_projects`: một hàng cho một chương đang sản xuất, chứa bản nguồn, bản dịch, giọng, trạng thái và audio cuối.
- `production_chunks`: các đoạn dịch; khóa chính `(project_id, position)`.
- `production_audio_parts`: các đoạn TTS tạm; khóa chính `(project_id, position)`.

Không lưu API key, token OpenAI hay binary audio trong D1. Audio nằm ở R2. Danh sách công việc chỉ trả metadata; nội dung dài chỉ tải khi quản trị viên mở một công việc.

## Review code và các sửa đổi sau review

1. **Đã sửa tua audio:** endpoint nghe thử trả `206` và `Content-Range` khi trình duyệt yêu cầu một khoảng byte.
2. **Đã sửa khả năng tiếp tục:** lỗi dịch/TTS không khóa vĩnh viễn công việc; sau khi sửa cấu hình, quản trị viên có thể bấm tiếp tục.
3. **Đã giảm lưu trữ:** xóa các PCM tạm sau khi ghép WAV thành công.
4. **Đã giữ định dạng văn bản:** bộ chia giữ ranh giới đoạn văn, không cắt từ bình thường.
5. **Đã giảm tải trang:** API danh sách không trả toàn bộ nguồn và bản dịch của tối đa 50 công việc.
6. **Đã dùng lại code:** bước phát hành gọi `chapterManagement` hiện có thay vì viết lại logic chương.

Không có thay đổi định dạng thuần túy tách riêng; các thay đổi CSS chỉ phục vụ giao diện xưởng nội dung.

## Kiểm thử

Đã chạy thành công:

- `npm run typecheck`
- `npm run lint`
- `npm test`: 19 tệp, 159 test đạt
- `npm run test:coverage`: đạt ngưỡng; tổng lines 95,27%
- `npm run build`

Đã thêm test cho chia văn bản, header WAV, luồng dịch → tạo giọng → ghép WAV → phát hành, thiếu API key, dọn PCM tạm và đọc audio theo range.

E2E cũ chưa khởi động vì repository thiếu `tests/fixtures/silence.mp3` mà `scripts/prepare-e2e.mjs` đã yêu cầu từ trước. Lỗi xuất hiện trước khi trình duyệt chạy và không thuộc code dịch/lồng giọng. Unit/integration/build đều đã đạt.

## Giới hạn còn lại

- Site chưa có `OPENAI_API_KEY`, nên nút dịch và tạo giọng sẽ bị khóa cho đến khi khóa được thêm dưới dạng secret.
- Dùng giọng dựng sẵn. Nhân bản giọng thật cần tài khoản đủ điều kiện và bản ghi đồng ý của chủ giọng nên chưa đưa vào bản này.
- Giới hạn một bản nguồn 20.000 ký tự và bản dịch 30.000 ký tự để kiểm soát thời gian, dung lượng và chi phí.
- Model TTS được cấu hình qua biến môi trường để có thể đổi mà không sửa code; model mặc định hiện tại cần được đổi trước thời điểm ngừng hỗ trợ theo thông báo của nhà cung cấp.
