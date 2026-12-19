# Báo cáo code: đầu ra MP3 mặc định — 03/12/2026

## Yêu cầu và kết quả

Tạo audio xong là nghe và tải MP3. Không thêm nút nén, bước chuyển đổi hoặc lựa chọn định dạng. File mới dùng MP3 mono, 24 kHz, 96 kbps. Phần đã tạo khi lỗi/dừng cũng tự chuẩn bị thành MP3, tên có hậu tố `-chua-hoan-tat`.

Việc mã hóa chạy trên máy người tạo. Không gửi audio đến dịch vụ chuyển đổi, không gọi TTS lại và không ghi audio mới lên D1/R2. Các đoạn PCM đang có trong IndexedDB vẫn dùng được để xuất MP3 khi mở lại công cụ.

## Các tệp thay đổi

| Tệp | Công dụng |
|---|---|
| `features/production/client/mp3.worker.ts` | Mã hóa các đoạn PCM thành một file MP3 trong Web Worker |
| `features/production/components/audio-output.tsx` | Tự chuẩn bị MP3, hiển thị player/link tải/dung lượng; xử lý lỗi và dọn Worker/URL |
| `features/production/components/studio.tsx` | Dùng đầu ra mới, đổi tên/link sang MP3, bỏ ghép WAV phía giao diện |
| `package.json`, `package-lock.json` | Khóa phiên bản encoder `@breezystack/lamejs` tại 1.2.7 |
| `public/licenses/lamejs/` | Thông báo bản quyền, giấy phép, nguồn chính xác và hướng dẫn thay/build lại encoder |
| `tests/e2e/production-local.spec.ts` | Kiểm tra MP3 thật, khôi phục, đổi giọng, tải về và đăng chương |
| `docs/ARCHITECTURE.md` | Cập nhật luồng mặc định MP3 và vị trí code |

Không thay API, schema, migration, key hoặc cấu hình nhà cung cấp. Không sửa backend đăng chương: backend hiện có đã nhận MP3. Bản WAV cũ trên kho website giữ nguyên để tải lại.

## Trước và sau

Trước, `studio.tsx` thêm header WAV vào PCM rồi dùng Blob đó để nghe/tải:

```ts
const bytes = speech.parts.reduce((sum, part) => sum + part.size, 0);
return new Blob([createWaveHeader(bytes), ...speech.parts], { type: 'audio/wav' });
```

Sau, giao diện hiển thị `AudioOutput` khi đã dừng tạo đoạn, có dữ liệu và nội dung/giọng vẫn khớp:

```tsx
{!busy && Boolean(speech?.parts.length) && speechMatches && <div className="production-audio">
  <strong>{audioComplete ? 'Audio hoàn tất' : `Audio chưa hoàn tất · ${speech!.parts.length}/${speechTotal} đoạn`} · {savedVoice?.label}</strong>
  <AudioOutput parts={speech!.parts} fileName={fileName} complete={audioComplete} />
</div>}
```

Tên file mới có đuôi `.mp3`. Đây là MP3 được mã hóa thật, không phải đổi tên WAV.

## Cách mã hóa

`mp3.worker.ts` dùng một encoder cho toàn bộ các đoạn. Đọc từng Blob, đưa PCM vào theo khối 1.152 mẫu và chỉ flush một lần ở cuối:

```ts
const encoder = new Mp3Encoder(1, 24_000, 96);
const output: Uint8Array<ArrayBuffer>[] = [];
for (const part of parts) {
  if (!(part instanceof Blob) || !part.size || part.size % 2) throw new Error('Đoạn audio đã lưu không hợp lệ.');
  const samples = new Int16Array(await part.arrayBuffer());
  for (let offset = 0; offset < samples.length; offset += 1152) {
    const encoded = encoder.encodeBuffer(samples.subarray(offset, offset + 1152));
    if (encoded.length) output.push(new Uint8Array(encoded));
  }
}
const tail = encoder.flush();
if (tail.length) output.push(new Uint8Array(tail));
const audio = new Blob(output, { type: 'audio/mpeg' });
```

Không tạo MP3 riêng cho từng đoạn rồi nối file, tránh chèn header/độ trễ encoder giữa các đoạn. Worker xử lý riêng giúp luồng giao diện tiếp tục phản hồi trong lúc mã hóa.

`audio-output.tsx` tự khởi động Worker, không cần người dùng bấm chuyển đổi:

```ts
import Mp3Worker from '../client/mp3.worker?worker';

worker = new Mp3Worker();
worker.postMessage(parts);
```

Nhận Blob `audio/mpeg` thì tạo URL cục bộ cho player và liên kết download. Dung lượng hiển thị và cảnh báo 50 MB dựa trên file MP3 thực. Khi chưa xong chỉ hiện “Đang chuẩn bị file MP3…”, chưa có link tải.

## Lưu trữ và lỗi

- Giữ PCM trong IndexedDB để tiếp tục TTS; không lưu thêm bản MP3 trùng vào IndexedDB. MP3 được tạo lại trên máy khi cần, không dùng thêm quota provider.
- Khi đổi nội dung/giọng, tiếp tục TTS hoặc rời công cụ: bỏ kết quả cũ, hủy Worker và thu hồi Blob URL. Đổi tên file không phải mã hóa lại.
- Lỗi tải Worker hoặc mã hóa: hiện lỗi bên dưới phần tạo, không hiển thị link tải giả. PCM đã lưu vẫn còn; tải lại trang để thử chuẩn bị MP3 lại.
- Cleanup trong `audio-output.tsx`:

```ts
return () => { active = false; worker?.terminate(); if (url) URL.revokeObjectURL(url); };
```

## Lý do chọn và review

Dự án chưa có bộ mã hóa MP3. Thêm một dependency có sẵn đơn giản hơn tự viết encoder hoặc đưa FFmpeg/server chuyển đổi vào hệ thống. Fork được chọn có ES module/TypeScript và sửa lỗi đóng gói của bản lamejs npm gốc. Không cần AudioContext để giải mã WAV vì đã có PCM đúng định dạng.

Nguồn: [README chính thức của fork](https://github.com/gideonstele/lamejs), [API encoder gốc](https://github.com/zhuker/lamejs). Phiên bản được khóa tại 1.2.7; không khẳng định thư viện đang được cập nhật thường xuyên.

Encoder dùng LGPL-3.0 và được build thành asset Worker riêng khoảng 164 KB. Thông báo/nguồn đúng commit `1fb0ef5fa177413107e2e107d054a9b994e3f79c` có trong `/licenses/lamejs/README.txt`; kèm archive nguồn, giấy phép và bản sao wrapper để thay/build lại. Archive không nằm trong luồng tải audio bình thường.

Review độc lập: không có phát hiện cần sửa trong logic MP3. Đã kiểm tra cleanup, kết quả cũ, giữ PCM khi lỗi và việc không gọi provider/ghi DB. Reviewer chỉ đọc code, không chạy test. Không thêm hệ thống job, cài đặt bitrate hoặc state lưu MP3 lâu dài.

Kiểm thử browser phát hiện lỗi tích hợp build mà review tĩnh chưa thấy: Vinext đổi `import.meta.url` thành đường dẫn `file:///ROOT/...`, khiến cách mở `new Worker(new URL(...))` thất bại. Đã đổi sang import `?worker` chuẩn của Vite; bản build tạo Worker với URL cùng origin `/_next/static/mp3.worker-…js`. Không vá URL thủ công hoặc sửa cấu hình framework toàn cục.

## Kết quả đo và kiểm thử

Mẫu tổng hợp 60 giây, PCM16 mono 24 kHz:

| Định dạng | Dung lượng |
|---|---:|
| WAV trước nén | 2.880.044 byte |
| MP3 96 kbps | 720.576 byte |
| Giảm | 74,98% |

Đây là phép đo dung lượng trên mẫu tổng hợp, không phải đánh giá cảm nhận chất lượng giọng. MP3 là định dạng nén mất dữ liệu.

- `npm run typecheck`: PASS.
- `npm run lint`: PASS.
- `npm test -- --reporter=dot`: 378/378 PASS, 24 tệp.
- Sites build helper: PASS; Worker được tạo thành asset riêng. Thông báo giới hạn phân loại route tĩnh của Vinext vẫn có như trước.
- `npm run security:secrets`: PASS, không phát hiện secrets.
- `git diff --check`: PASS.
- `npm run test:e2e -- tests/e2e/production-local.spec.ts`: 16 ca PASS sau khi sửa URL Worker; 2 ca upload ban đầu bị lỗi cách dùng cookie trong test.
- `npm run test:e2e -- tests/e2e/production-local.spec.ts --grep E-LOCAL-MP3-UPLOAD`: 2/2 PASS sau khi dùng fetch của phiên trình duyệt và nhận đúng phản hồi audio hỗ trợ HTTP 206. Tổng cộng 18/18 ca đã PASS trên desktop/mobile; không sửa auth hoặc backend để làm test qua.

Kiểm thử browser dùng provider giả lập nhưng encoder MP3 thật. Kiểm tra MPEG Layer III/24 kHz/96 kbps/mono; giải mã bằng WebAudio để kiểm tra thời lượng, biên độ và thứ tự các tần số ở từng đoạn. Các ca khác kiểm tra lỗi/quota, tải lại, đổi giọng, tách tài khoản, lỗi lưu cục bộ, upload MP3 vào chương và lỗi Worker rồi khôi phục. Tất cả chạy trên QA local, không tạo dữ liệu công khai hoặc dùng quota TTS thật.

## Giới hạn và triển khai

- Mã hóa phụ thuộc CPU của thiết bị và thời lượng audio; file dài có thể cần chờ. Không chạy tiếp khi đóng tab.
- Đổi định dạng tải về không làm giảm dung lượng PCM đang giữ trong IndexedDB. Người dùng vẫn cần tải file cần giữ về ổ đĩa.
- Giới hạn đăng chương vẫn là 50 MB. File MP3 lớn hơn vẫn tải về được.
- Không đánh giá lại giọng thật hoặc hạn mức dịch vụ trong lượt này.
- Đã xuất bản Site v37 thành công lúc 07:23 ngày 03/12/2026 (giờ Việt Nam), commit nội bộ `a23fabeae9595fb7462e445fe534ebded0ec5fb3`, deployment `appgdep_6b10b67842c08191945d488a5e8d61f5`, environment revision 33.
- Đã mở bản công khai và trang quản trị sau triển khai. Phiên trình duyệt hiện chưa đăng nhập, nên chưa xác nhận thao tác tạo MP3 bằng tài khoản thật trên production. Kiểm thử tạo/tải/đăng MP3 đã PASS trong QA local như ghi ở trên.
- Không đẩy GitHub trong lượt này; công bố Site dùng kho source nội bộ riêng.
- Báo cáo ngày 02/12 có bổ sung biên nhận triển khai từ lượt trước; không phải thay đổi tính năng của lượt này.
