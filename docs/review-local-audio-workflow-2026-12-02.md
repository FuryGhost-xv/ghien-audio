# Báo cáo code: tách đăng truyện và tạo audio — 02/12/2026

## 1. Kết quả

| Luồng | Cách dùng | Nơi lưu |
|---|---|---|
| Quản lý truyện | Tạo/sửa truyện, thêm chương, chọn MP3 hoặc WAV, lưu và đăng | Metadata trong D1; media đã tải lên trong R2 |
| Dịch & lồng giọng | Nhập văn bản độc lập, dịch nếu cần, chọn giọng, tạo audio, nghe và tải WAV | Một bản làm việc theo tài khoản trong IndexedDB của trình duyệt đang dùng |

Không phải chọn truyện hoặc số chương để dịch/tạo giọng. Công cụ không tự tạo chương, không tự đăng và không lưu nội dung/audio mới vào database hoặc kho media của website. Server vẫn kiểm tra ADMIN, giữ API key và gửi đoạn văn đến nhà cung cấp AI.

Muốn đăng kết quả: tải file về → Quản lý truyện → Chỉnh sửa → Thêm chương → chọn file → Lưu. File cũng dùng được ngoài website.

## 2. Bỏ phụ thuộc vào truyện

Tệp: `features/production/components/studio.tsx`.

Trước đây giao diện nhận danh sách truyện và gửi mã truyện, số chương khi tạo công việc:

```tsx
export function ProductionStudio({ novels }: { novels: AdminNovel[] }) {
```

```ts
const result = await api<ProductionResponse>('/api/admin/production', {
  action: 'create', novelId, chapterNumber: number, title,
  sourceLanguage: language, sourceText: source,
});
```

Hiện tại giao diện chỉ tải cấu hình dịch vụ và mã tài khoản dùng làm khóa lưu cục bộ:

```tsx
export function ProductionStudio() {
  const resource = useResource<ProductionWorkspaceResponse>('/api/admin/production');
  if (!resource.data) return resource.error ? <Notice>{resource.error}</Notice> : <Loading label="Đang mở công cụ tạo audio…" />;
  return <LocalStudio key={resource.data.viewerId} config={resource.data} />;
}
```

`features/admin/components/admin.tsx` gọi `<ProductionStudio/>`, không truyền danh sách truyện. Nút phát hành và lựa chọn công việc/chương cũ đã được bỏ khỏi công cụ này. Người dùng chọn một trong hai cách nhập: có sẵn tiếng Việt hoặc cần dịch sang tiếng Việt.

## 3. API chỉ xử lý rồi trả kết quả

Tệp: `features/production/server/routes.ts`.

Hai action mới: `translate` nhận một đoạn tối đa 6.000 ký tự; `synthesize` nhận một đoạn tối đa 1.000 ký tự. Schema strict từ chối trường thừa, ngôn ngữ và giọng ngoài danh sách. ADMIN và cùng origin vẫn bắt buộc.

```ts
const input = generationSchema.parse(raw);
if (input.action === 'translate') {
  const text = await translateToVietnamese({
    groqApiKey: env.GROQ_API_KEY,
    groqModel: env.GROQ_TRANSLATION_MODEL,
    geminiApiKey: env.GEMINI_API_KEY,
    geminiModel: env.GEMINI_TRANSLATION_MODEL,
  }, input.provider, input.text, input.sourceLanguage);
  return Response.json({ text }, { headers });
}
const pcm = await createVoicePcm(speechConfig, input.text, input.voice);
return new Response(new Uint8Array(pcm), { headers: { ...headers, 'Content-Type': 'application/octet-stream' } });
```

Không gọi thao tác ghi DB/R2. Các action cũ `create`, `translate_next`, `prepare_audio`, `voice_next`, `publish` trả HTTP 410 để tab cũ không tiếp tục ghi theo luồng đã bỏ.

Tệp `server/api.ts` đưa route production trước bước chuẩn hóa dữ liệu và làm mới cache catalog. Vì dịch/tạo giọng độc lập không thay đổi truyện, không cần chạy những bước đó:

```ts
const { db, audio } = catalogStore();
const context = { request, url, path, method, db, audio };
const production = await productionRoutes(context);
if (production) return production;
await ensureCompactData(db);
```

`features/production/server/studio.ts` chỉ giữ phần đọc dữ liệu/audio cũ. Các hàm tạo công việc, ghi từng đoạn và phát hành đã được xóa. Không xóa bảng, migration hoặc media cũ. Giao diện có mục tải lại audio cũ, tối đa 50 bản mới nhất có file.

## 4. Lưu cục bộ và tiếp tục khi bị ngắt

Tệp mới: `features/production/client/local-draft.ts`.

Dùng IndexedDB có sẵn trên trình duyệt. Audio lưu dạng Blob, không chuyển base64 hay đưa vào localStorage. Khóa của bản làm việc là mã tài khoản do server trả về. Hàm lưu chỉ hoàn tất khi transaction đã commit:

```ts
export async function saveLocalDraft(viewerId: string, draft: LocalAudioDraft): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('drafts', 'readwrite');
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(new Error('Không lưu được trên trình duyệt. Kiểm tra dung lượng và quyền lưu trữ; tải audio đang có về trước khi đóng trang.'));
    transaction.objectStore('drafts').put(draft, viewerId);
  });
}
```

Trước khi gọi dịch vụ, lưu nội dung/giọng đang dùng. Sau mỗi đoạn thành công, lưu đoạn đó xong mới gửi tiếp. Hết hạn mức hoặc lỗi mạng thì dừng và cho tiếp tục; không tự thử lại nhiều lần hoặc đổi nhà cung cấp.

Trong `studio.tsx`, chỉ dùng lại audio khi nội dung và giọng khớp. Đổi giọng sẽ tạo mới, không ghép lẫn giọng cũ:

```ts
const resume = oldSpeech?.text === draft.text && oldSpeech.voice === draft.voice && oldSpeech.parts.length < parts.length;
next.speech = resume ? oldSpeech : { text: draft.text, voice: draft.voice, parts: [] };
```

Bản dịch tiếp tục theo nguồn/ngôn ngữ/provider khớp. Sửa nội dung tiếng Việt bằng tay xóa checkpoint dịch, tránh tiếp tục rồi ghi đè bản sửa. Khi xử lý, các trường nhập bị khóa; nút Dừng vẫn dùng được. Rời công cụ hủy request và không gửi đoạn tiếp theo.

## 5. Nghe và tải file

Tệp: `features/production/components/studio.tsx`.

Dùng hàm tạo header WAV đã có và Blob của các đoạn PCM, không thêm encoder hoặc dependency:

```ts
const audioBlob = useMemo(() => {
  if (!speech?.parts.length) return null;
  const bytes = speech.parts.reduce((sum, part) => sum + part.size, 0);
  return new Blob([createWaveHeader(bytes), ...speech.parts], { type: 'audio/wav' });
}, [speech]);
```

Blob URL thuộc máy đang dùng, được thu hồi khi thay audio hoặc rời công cụ. Nút tải dùng liên kết download chuẩn của trình duyệt. File đầy đủ ghi “Audio hoàn tất”; file còn thiếu ghi số đoạn và nút “Tải phần đã tạo”, tên có hậu tố `-chua-hoan-tat`. Đổi nội dung/giọng ẩn player của bản không còn khớp.

## 6. Đăng lại file WAV

`features/admin/components/admin-novel-editor.tsx` nhận MP3/WAV, đọc thời lượng bằng player hiện có và gửi đúng MIME:

```ts
const contentType = /\.wav$/i.test(selected.name) ? 'audio/wav' : 'audio/mpeg';
const durationSeconds = await readDuration(selected);
```

`features/admin/server/admin-chapters.ts` kiểm tra nội dung thực, không chỉ phần mở rộng. Các điều kiện chính trong `isPcmWaveHeader`:

```ts
return text(0) === 'RIFF' && text(8) === 'WAVE' && view.getUint32(4, true) + 8 === size
  && text(12) === 'fmt ' && view.getUint32(16, true) === 16 && view.getUint16(20, true) === 1
  && (channels === 1 || channels === 2) && sampleRate > 0 && view.getUint16(34, true) === 16
  && view.getUint16(32, true) === blockAlign && view.getUint32(28, true) === sampleRate * blockAlign
  && text(36) === 'data' && dataLength === size - 44 && dataLength % blockAlign === 0;
```

Giữ giới hạn 50 MB, kiểm tra quyền sở hữu truyện/chương và kích thước thực của stream. R2 dùng đuôi/MIME đúng loại; upload lỗi xóa object chưa hoàn tất. WAV hỗ trợ PCM 16-bit mono/stereo với header chuẩn 44 byte, đúng định dạng công cụ xuất; chưa nhận mọi biến thể WAV có chunk metadata hoặc codec nén.

## 7. Review và đơn giản hóa

- Bỏ quy trình project → chunk DB → audio part R2 → publish khỏi luồng tạo giọng mới. Giữ một form và một hàm xử lý tuần tự cho dịch/tạo audio.
- Tái sử dụng bộ chia văn bản, provider, giọng, header WAV và upload. Không thêm dependency, bảng DB, hàng đợi nền hay service mới.
- `app/globals.css`: xóa CSS của danh sách công việc, bước phát hành và preview controls đã bỏ; giữ màu, bo góc và responsive hiện có. Đây là thay đổi giao diện/hành vi, chưa có số đo tăng tốc để báo phần trăm.
- `features/production/types.ts`: thêm kiểu cấu hình và danh sách ngôn ngữ dùng chung; bỏ kiểu response ghi dự án không còn dùng. `docs/ARCHITECTURE.md` cập nhật vị trí và hai luồng mới.
- Review độc lập frontend phát hiện: bấm Dừng trong lúc ghi IndexedDB thất bại có thể che lỗi lưu. Đã sửa để chỉ coi DOMException AbortError là thao tác dừng:

```ts
const stopped = error instanceof DOMException && error.name === 'AbortError';
if (requestRef.current === controller) setNotice({ stage, stopped,
  text: stopped ? 'Đã dừng. Các đoạn hoàn tất được giữ lại để tiếp tục.' : errorMessage(error) });
```

- Có kiểm thử hồi quy giữ thông báo lỗi và audio vừa nhận trong RAM. Review độc lập API/upload cuối không có phát hiện cần sửa trong phạm vi diff. Reviewer chỉ đọc mã; kết quả thực thi bên dưới do phiên chính ghi nhận.
- Bổ sung xác nhận triển khai trong báo cáo ngày 01/12 đi cùng source nội bộ; đây là tài liệu của lượt trước, không phải chức năng mới.

## 8. Kiểm thử

| Kiểm tra | Kết quả |
|---|---|
| TypeScript, ESLint | PASS |
| Unit/API/integration | 378/378 PASS, 24 tệp |
| Tập integration quản trị gồm MP3/WAV | 33/33 PASS (nằm trong tập trên) |
| E2E luồng mới, desktop và mobile | 14/14 PASS |
| E2E chức năng cũ: hồ sơ, thư viện, bình luận, đăng chương, các route | 10/10 PASS |
| Build Sites | PASS |
| Quét secrets source và lịch sử Git | PASS |

API tests so sánh `total_changes()`, nội dung bảng liên quan và R2 trước/sau từng request, chứng minh không ghi dữ liệu mới. Upload tests gồm header/MIME sai, file thiếu/thừa dữ liệu và quyền truyện/chương.

Browser E2E kiểm tra: chia đoạn, hết quota rồi reload/tiếp tục, sửa bản dịch thủ công, đổi giọng, hủy/rời tab, thiếu key, lỗi ghi cục bộ, lỗi lưu trùng thao tác Dừng, tách draft theo tài khoản. File WAV mới được tải thật và so sánh byte với kết quả mong đợi. Bài audio cũ kiểm tra link/download và HTTP body riêng vì download native bỏ qua mock route của Playwright.

Lượt E2E đầu có 8 ca thất bại do selector của textarea có nội dung và cách mock download. Đã sửa selector theo accessible role/name và kiểm tra HTTP riêng; chạy lại toàn bộ 14 ca luồng mới đều qua. Không sửa chức năng để né kiểm thử.

Kiểm thử dùng DB/bucket QA và mock provider, không gửi nội dung thật hoặc dùng quota thật. Build còn thông báo Vinext chưa phân loại được một số route bằng phân tích tĩnh; đây không phải lỗi build.

## 9. Giới hạn

- “Lưu trên máy” là IndexedDB của trình duyệt, không tự ghi vào Downloads. Bấm tải để có file riêng trên ổ đĩa.
- Lưu khi bắt đầu Dịch/Tạo và sau từng đoạn; chỉnh sửa chưa bấm chạy chưa được lưu. Xóa dữ liệu trình duyệt, chế độ riêng tư hoặc đổi máy có thể mất bản này. Nên tải file cần giữ về máy.
- Dùng một tab. Không chạy tiếp khi đóng tab/tắt máy; mở lại có thể tiếp tục phần đã lưu. Hủy trình duyệt không bảo đảm provider ngừng tính quota cho request đã nhận.
- Hết chỗ lưu thì dừng. Audio vừa nhận còn trong RAM có thể tải trước khi đóng. Khóa theo tài khoản tránh trộn draft trên UI, không mã hóa chống người có quyền mở dữ liệu profile trình duyệt.
- Xuất WAV PCM, chưa nén MP3. WAV lớn hơn MP3; trên 50 MB vẫn tải về được nhưng cần chia nội dung ngắn hơn để đăng chương.
- Văn bản vẫn qua server đến nhà cung cấp AI. Không ghi DB/R2 của website không có nghĩa provider không xử lý dữ liệu.
- Chất lượng/đặc điểm giọng thật phụ thuộc provider, chưa được đánh giá lại bằng gọi dịch vụ thật trong lượt này.

## 10. Triển khai

- Bản công khai: **v36**, triển khai thành công ngày 02/12/2026, 19:55 giờ Việt Nam.
- URL: https://ghien-audio-moi.merindatyolariwin48b.chatgpt.site/admin
- Source nội bộ: `35b63543662c86b52a89c2fc7fedaaea76b21479`.
- Saved version: `appgprj_6ad9b1fa20a8819194dda408d0643cf7~appgver_5caf7da0e54c819190d8979e06bbc183`.
- Deployment: `appgdep_6b10152b4ea48191abf670ef506ec787`, trạng thái `succeeded`, env revision 33.
- Đã tải lại tab quản trị công khai, xác nhận cả hai cách nhập hiện đúng, không còn trường truyện/chương; SpeechifyAI/Gemini và mục audio cũ vẫn hiện. Kiểm tra này không bấm gọi provider hoặc tạo dữ liệu thật.
- Không cập nhật GitHub trong lượt này. Phần xác nhận sau triển khai được bổ sung vào báo cáo local sau commit nội bộ nêu trên.
