# Báo cáo code: tích hợp Gemini TTS và nghe thử

Ngày: 27/11/2026, giờ Việt Nam.

## 1. Yêu cầu và kết quả

Người dùng muốn thử Gemini vì chưa thiết lập được billing cho WaveNet. Thêm Gemini vào xưởng nội dung, giữ luồng nhập tiếng Việt, tạo từng đoạn, nghe lại và phát hành hiện có.

Model dùng: `gemini-3.8-flash-tts`, qua Gemini Developer API. Bốn giọng: Charon, Puck, Kore và Aoede; mặc định Charon. Model được chọn theo tài liệu Google dành cho audiobook/narration; chưa có phép đo độc lập để khẳng định chất lượng giọng.

Thêm nút **Nghe thử Gemini** tạo một câu mẫu cố định bằng giọng Charon. Mẫu này trả trực tiếp về trình duyệt, không tạo công việc, chương, bản ghi D1 hoặc file R2. Tạo audio chương vẫn dùng quy trình hiện có và lưu vào R2.

Site đã có secret `GEMINI_API_KEY` cho dịch. Vì người dùng chọn Gemini TTS, server dùng cùng khóa cho tính năng thuộc cùng Gemini API. Không dùng khóa này cho WaveNet; không tạo/sửa secret, bật billing hoặc đăng ký gói trả phí.

## 2. Vị trí sửa

| Tệp | Công dụng |
|---|---|
| `features/production/server/speech.ts` | Nhánh gọi Gemini, kiểm tra audio hoàn chỉnh và dùng lại bộ đọc WAV |
| `features/production/server/routes.ts` | Đọc secret trên server; endpoint nghe mẫu cố định có kiểm tra ADMIN/Origin |
| `features/production/types.ts` | Provider Gemini, bốn giọng và mặc định Charon |
| `features/production/components/studio.tsx` | Chọn Gemini, hiển thị cấu hình, nút nghe mẫu và player |
| `app/globals.css` | Thẻ cấu hình ba dịch vụ thành ba cột; mobile giữ một cột |
| `.env.example` | Giải thích Gemini API key dùng cho dịch/TTS và WaveNet có khóa riêng |
| `tests/unit/production-ai.test.ts` | Request, lỗi, khóa và dữ liệu WAV của Gemini |
| `tests/api/production.test.ts` | Quyền, secret, nghe mẫu không lưu dữ liệu và luồng audio qua API |
| `tests/integration/production.test.ts` | Ghép WAV, retry quota và phát hành bằng Gemini |
| `tests/e2e/full-coverage.spec.ts` | Giao diện Gemini, nghe mẫu, retry và hồi quy Azure/WaveNet |

Không thêm bảng, migration, thư viện, SDK, queue hoặc module riêng.

## 3. Code và cách hoạt động

### 3.1. Kết nối Gemini trên server

Vị trí: `features/production/server/routes.ts`.

Trước, `speechConfig` chỉ đọc Azure và Google Cloud TTS. Sau, thêm:

```ts
geminiTtsApiKey: env.GEMINI_API_KEY,
```

Browser chỉ nhận `voiceProviders.gemini` dạng boolean. Key không nằm trong JSON trả về hoặc bundle client. Có key chỉ cho biết đã có cấu hình, không xác nhận quyền model hoặc quota tài khoản.

### 3.2. Nội dung và chỉ dẫn giọng được gửi riêng

Vị trí: `features/production/server/speech.ts`.

Nhánh mới gọi endpoint cố định:

```text
https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent
```

Phần body thực tế:

```ts
contents: [{ role: 'user', parts: [{
  text: input,
  speechMetadata: { style: 'Đọc nguyên văn bằng tiếng Việt, rõ ràng, nhịp vừa phải, phù hợp kể chuyện.' },
}] }],
generationConfig: {
  responseModalities: ['AUDIO'],
  speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice.name } } },
  responseFormat: { audio: { mimeType: 'AUDIO_WAV', sampleRate: 24_000, delivery: 'INLINE' } },
},
```

Text chứa đúng lời cần đọc. Chỉ dẫn giọng nằm ở metadata theo schema Gemini 3.8, giúp tránh đọc lời hướng dẫn thành nội dung. Giọng lấy từ danh sách cho phép; browser không truyền được endpoint hoặc model tùy ý.

### 3.3. Kiểm tra audio trước khi lưu

Trước, parser WAV chỉ được gọi với bytes từ WaveNet. Sau, parser nhận base64 và nhãn dịch vụ, để Gemini và WaveNet dùng cùng kiểm tra RIFF/format/chunk.

```ts
const candidate = result.candidates?.[0];
const parts = candidate?.content?.parts?.filter(part => part.inlineData);
const audio = parts?.[0]?.inlineData;
if (candidate?.finishReason !== 'STOP' || parts?.length !== 1
  || audio?.mimeType?.split(';')[0].toLowerCase() !== 'audio/wav'
  || typeof audio.data !== 'string' || !audio.data) throw new Error('Incomplete audio');
pcm = wavePcm(audio.data, label);
```

Chỉ nhận kết quả đã dừng bình thường, đúng một phần audio và WAV hợp lệ. Parser cũ tiếp tục kiểm tra mono, PCM 16 bit/24 kHz, độ dài RIFF và từng chunk. Không thêm WAV header lên toàn bộ file WAV trả về; lấy PCM rồi dùng cơ chế ghép hiện có để có đúng một header cuối.

Quota 429 được trả về để quản trị viên tiếp tục sau. Không tự chuyển dịch vụ hoặc retry liên tục. Lỗi provider không chuyển nguyên body hoặc key về client. Kết quả hiện là **WAV**, chưa thêm chuyển mã MP3.

### 3.4. Nghe mẫu không ghi dữ liệu

Vị trí: `features/production/server/routes.ts`.

```ts
if ((raw as { action?: unknown } | null)?.action === 'preview_gemini') {
  z.object({ action: z.literal('preview_gemini') }).strict().parse(raw);
  const pcm = await createVoicePcm(speechConfig,
    'Xin chào. Đây là giọng đọc tiếng Việt trên Ghiền Audio. Chúc bạn có những phút giây nghe truyện vui vẻ.',
    'gemini:Charon');
  return new Response(createWaveFile([pcm]), { headers: { ...headers, 'Content-Type': 'audio/wav' } });
}
```

Nhánh nằm sau kiểm tra ADMIN và same-origin. Body chỉ nhận action cố định; không nhận text dài, project hoặc endpoint tùy ý. Trả `private, no-store` để mẫu không vào cache dùng chung. Không gọi `productionAction`, không ghi D1/R2.

UI gọi POST và chuyển blob trả về thành URL cho `<audio controls>`. Khi thử lại, mẫu cũ được bỏ; khi đóng giao diện, request được hủy và URL blob được thu hồi. Không tự phát âm thanh hoặc tự gọi Google lúc mở trang.

## 4. Luồng sử dụng

1. ADMIN mở **Dịch & lồng giọng**, bấm **Nghe thử Gemini** để tạo mẫu Charon bằng key hiện có.
2. Muốn làm audio chương: chọn nguồn Tiếng Việt, dán nội dung và tạo bản sản xuất.
3. Biên tập nội dung, chọn Gemini TTS và một trong bốn giọng, bấm lưu/chuẩn bị.
4. Các đoạn tối đa 1.000 ký tự lần lượt được gửi sang Gemini; phần DONE được giữ khi gặp lỗi quota.
5. Ghép WAV, nghe thử rồi bấm phát hành. Công việc đã chuẩn bị bằng Azure/WaveNet tiếp tục giữ giọng cũ khi mở lại.

Audio chương đã lưu tiếp tục nghe được khi tắt máy cá nhân. Quá trình gọi từng đoạn hiện vẫn cần tab mở; chưa bổ sung tác vụ chạy nền độc lập.

## 5. Free Tier và cấu hình

Gemini Developer API có gói Free cho model TTS được chọn, không yêu cầu bật Cloud billing để dùng Free Tier. Hạn mức thực tế tùy project/model và phải xem trong AI Studio; không quy đổi thành cam kết số ký tự hoặc số chương miễn phí cố định.

Không bật billing hoặc nâng hạng tự động trong code. Web không đọc được trạng thái thanh toán Google từ key. Dùng project Free Tier của người dùng; quyền model, xác minh project và quota thực tế cần kiểm tra bằng request thật.

Nguồn chính thức đã kiểm tra ngày 27/11/2026:

- [Model và trường hợp audiobook](https://aistudio.google.com/docs/models/gemini-3.8-flash-tts)
- [Speech generation và WAV](https://aistudio.google.com/docs/speech-generation)
- [REST GenerationConfig và AudioResponseFormat](https://aistudio.google.com/api-reference/generate-content)
- [Giá](https://aistudio.google.com/docs/pricing), [billing](https://aistudio.google.com/docs/billing), [hạn mức](https://aistudio.google.com/docs/rate-limits)

## 6. Review và đơn giản hóa

Root đọc diff cuối. Một agent khác viết unit tests và review độc lập code server/UI do root và agent frontend viết; không phát hiện vấn đề cần sửa. Không gọi việc review unit tests do chính agent đó viết là review độc lập.

Dùng lại request timeout/lỗi, danh sách giọng, parser WAV, luồng resume, D1/R2 và player. Nút mẫu dùng câu cố định để thử key/giọng mà không tạo dữ liệu thử vĩnh viễn. Không có SDK hoặc abstraction mới cho một endpoint.

Giới hạn có sẵn: nhiều tab cùng chuẩn bị/tạo audio của một công việc có thể cạnh tranh ghi dữ liệu. Lần này không sửa cơ chế đồng thời; nên thao tác một tab/công việc. Giọng là prebuilt, chưa đánh giá mức giống video mẫu; video không được gửi đến Google.

## 7. Kiểm thử

| Lệnh/kiểm tra | Kết quả |
|---|---|
| `npm run typecheck` | PASS |
| `npm test` | PASS: 23 tệp, 261 tests |
| `node <Sites plugin>/scripts/build-site.mjs` | PASS sau khi frontend/preview chốt |
| E2E desktop | PASS: 9/9, 30,3 giây |
| E2E mobile | PASS: 9/9, 30,9 giây |
| Gitleaks 8.30.1 working tree và lịch sử | PASS: không phát hiện secret, lịch sử 120 commits |
| `git diff --check` | PASS |

API/unit/integration dùng SQLite/R2 và HTTP transport giả lập; không gọi Google thật. Kiểm tra payload/verbatim text, đủ bốn giọng, quota/403 không lộ body/key, thiếu cấu hình không gọi mạng, MIME/base64/WAV sai, kết quả chưa xong hoặc nhiều audio, resume bỏ phần DONE, ghép đúng WAV và phát hành.

Endpoint mẫu có kiểm thử ADMIN/Origin, body nghiêm ngặt, thiếu key, WAV trả về và không ghi storage. Browser test kiểm tra mẫu thành công rồi 429 bỏ mẫu cũ, không autoplay; giữ regression Azure/WaveNet và giọng đã chuẩn bị.

E2E chạy từng project với `.qa/state` riêng để tránh dùng chung hạn mức 10 lần đăng nhập của tài khoản QA:

```text
npx playwright test tests/e2e/full-coverage.spec.ts --project desktop --grep 'E-GEMINI-PREVIEW|E-WAVENET-VI|E-TTS-UI|E-PRODUCTION-UI|E-ADMIN:'
npx playwright test tests/e2e/full-coverage.spec.ts --project mobile --grep 'E-GEMINI-PREVIEW|E-WAVENET-VI|E-TTS-UI|E-PRODUCTION-UI|E-ADMIN:'
```

Ảnh/trace nằm trong `outputs/gemini-tts-20261127` và test output bị ignore. Đã xem ảnh mẫu nghe thử desktop/mobile; các test kiểm tra không tràn ngang trong luồng TTS. Kiểm tra gọi Google thật được ghi riêng sau triển khai, không suy ra từ việc test giả lập đạt.

## 8. Source và triển khai

- Base source: `b716774904fcb5cdc49b1ce5b8c81913a1659c4f`, Site version trước sửa: **18**.
- Site: `appgprj_6ad9b1fa20a8819194dda408d0643cf7`, giữ quyền truy cập công khai.
- Không cập nhật GitHub trong yêu cầu này. Internal Sites source được dùng riêng cho xuất bản.
- Không đổi database schema hoặc dữ liệu chương đã xuất bản. Các báo cáo local đang sửa ở checkout active được giữ nguyên khi đồng bộ.
- Kết quả triển khai và thử Google thật được ghi sau khi có trạng thái cuối; build thành công không thay thế xác nhận xuất bản.
