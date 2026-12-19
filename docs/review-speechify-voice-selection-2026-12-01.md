# Báo cáo chọn giọng và vị trí báo lỗi — 01/12/2026

## Yêu cầu và bằng chứng ban đầu

Người dùng nghe audio chương sau Tạo/Tạo lại và báo cả bốn giọng giống giọng nữ. Database của công việc gần nhất lưu `speechify:lam` (Khánh). Code hiện tại gửi giọng chọn → `prepare_audio.voice` → `production_projects.voice` → `voiceNext` → `voice_id`. Chưa có bằng chứng luồng này đổi sang giọng nữ; không sửa ID theo phỏng đoán.

## 1. Đưa lỗi xuống dưới nút thao tác

Vị trí: `features/production/components/studio.tsx`, component `ProductionEditor`.

Trước: ba thông báo ở ngay dưới header, phía trên textarea dài. Một bước thành công trước đó có thể vẫn hiện cạnh lỗi của bước tiếp theo.

```tsx
{message && <Notice kind="success">{message}</Notice>}
{failure && <Notice>{failure}</Notice>}
{project.lastError && !failure && <Notice>{project.lastError}</Notice>}
```

Sau: một khối đặt dưới nhóm nút chuẩn bị/tạo/tiếp tục audio, trước player. Ưu tiên lỗi mới; nếu tải lại trang thì dùng lỗi đã lưu trên server; chỉ hiện thành công khi không có lỗi.

```tsx
{(failure || project.lastError)
  ? <Notice>{failure || project.lastError}</Notice>
  : message && <Notice kind="success">{message}</Notice>}
```

Không thêm state theo dõi vị trí hay hiệu ứng cuộn. `Notice` giữ `role="alert"` cho lỗi. Lỗi tạo công việc đặt dưới nút Tiếp tục chọn giọng/Tạo bản dịch; lỗi nghe mẫu có state `previewFailure` riêng và nằm dưới nút nghe mẫu, tránh hiện nhầm khu vực.

## 2. Chọn đúng giọng cho mẫu nghe ngắn

Vị trí: `features/production/components/studio.tsx`, `ProductionStudio`; `features/production/server/routes.ts`.

Trước, mẫu Speechify luôn dùng Thanh Diệp:

```ts
action === 'preview_speechify' ? 'speechify:thanh-diep' : 'gemini:Charon'
```

Sau, dropdown riêng chọn giọng cho mẫu; request chứa ID giọng:

```ts
const voice = service === 'speechify' ? sampleVoice : 'gemini:Charon';
body: JSON.stringify({
  action: `preview_${service}`,
  ...(service === 'speechify' ? { voice } : {}),
})
```

Server chỉ chấp nhận giọng thuộc danh sách Speechify. Schema Gemini không nhận trường voice, tránh nhận một giọng nhưng âm thầm dùng giọng khác. Giá trị mặc định chỉ áp dụng khi client cũ không gửi voice.

```ts
const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('preview_gemini') }).strict(),
  z.object({
    action: z.literal('preview_speechify'),
    voice: z.string().refine(value => productionVoices.some(item =>
      item.provider === 'speechify' && item.id === value,
    ), 'Giọng nghe mẫu không hợp lệ.').default('speechify:thanh-diep'),
  }).strict(),
]).parse(raw);
const voice = input.action === 'preview_speechify' ? input.voice : 'gemini:Charon';
```

Mẫu chỉ dùng câu chào cố định, không đọc văn bản truyện và không ghi DB/R2. Dropdown bị khóa trong lúc tạo; đổi lựa chọn bỏ mẫu cũ; URL blob được thu hồi theo cleanup đã có. Việc nghe mẫu vẫn dùng hạn mức của dịch vụ. Đây là công cụ đối chiếu; người dùng đã xác nhận lỗi xảy ra ở audio chương nên không coi mẫu Thanh Diệp cố định là nguyên nhân đã tìm được.

`app/globals.css`: thêm hai rule cho label/select và căn các nút xuống đáy. Dùng màu nền, viền và chữ hiện có, bo góc 8px, flex-wrap cho màn nhỏ. Đây là thay đổi giao diện, không phải cải thiện hiệu năng đo được.

## 3. Hiện tên giọng của audio chương

Vị trí: `features/production/components/studio.tsx`, khối `.production-audio` trong editor.

```tsx
<strong>Audio do AI tạo · {savedVoice?.label || 'Giọng cũ'} · {Math.round(project.durationSeconds / 60)} phút</strong>
```

Tên này lấy từ giọng đã lưu của audio, không lấy lựa chọn chưa áp dụng trong dropdown. Luồng tạo chương vẫn là: chọn giọng → lưu qua `prepare_audio` → tạo từng đoạn bằng giọng đã lưu → ghép WAV → nghe → phát hành. Không đổi schema DB, cách chia đoạn hoặc thêm dịch vụ thay thế.

## 4. Kết quả kiểm tra thật và giới hạn

Đã gọi mẫu câu cố định trên Site bằng cả bốn ID: `thanh-diep`, `lam`, `ngon`, `an-nhien`. Cả bốn trả WAV thành công. Hash SHA-256 của file tải qua player khác nhau:

| Giọng được yêu cầu | SHA-256 WAV |
| --- | --- |
| Thanh Diệp | `a0471a10ab83e947df96e3053fb2960fa12eac85969f916a52e3799ded918819` |
| Khánh | `50a9c0a9530bc96f5f7cfd6c51d93c3a15bdbeffb1438ff2e9eb183823b255c2` |
| Dung | `d82fd18a2323ac7763f24cefc2623e88f6ff18c55f3ccd813ee7f2ade670462d` |
| An Nhiên | `af53145b0adb8c1341b86bc4fdea41b79e46c8fb1512365bcb0922d2687f19dd` |

Các hash chỉ chứng minh dữ liệu trả về khác nhau; không chứng minh giọng nam/nữ hay chất lượng nghe. Công cụ hiện tại không nghe và đánh giá được các file này. Chưa xác định được nguyên nhân người dùng nghe bốn giọng như nữ và chưa tuyên bố lỗi đó đã được sửa dứt điểm.

API danh sách giọng thực tế trả HTTP 403; đã đề nghị chủ Site bật **Voices: Read** trên key Speechify để kiểm tra tiếp. Mapping hiện tại vẫn khớp [tài liệu giọng chính thức](https://docs.speechify.ai/build/guides/text-to-speech/language-support#staff-picks-for-every-language). [API danh sách giọng](https://docs.speechify.ai/build/api-reference/v1/voices/get) dùng để đối chiếu sau khi có quyền.

Bản v34 chỉ thêm chẩn đoán tạm cho mẫu cố định: ID giọng, số byte/hash PCM, trạng thái đọc catalog. Không ghi API key hay nội dung truyện. Code chẩn đoán và request catalog phụ đã được xóa khỏi bản cuối; không để thêm request vào mỗi lần nghe mẫu. Không thay audio, văn bản hay dữ liệu chương đang có trên production.

## 5. Review và kiểm thử

Áp dụng Ponytail: dùng dropdown HTML, danh sách giọng và adapter đang có; không thêm dependency, bảng dữ liệu, cơ chế cache, bộ xử lý âm thanh hay service layer. Hai state thêm vào chỉ phục vụ lựa chọn mẫu và lỗi đúng khu vực.

Đã có review độc lập diff so với `44aa760`: không còn phát hiện cần sửa về tính đúng/sự đơn giản. Review kiểm tra giọng request, validation, tách lỗi/mẫu khỏi chương, cleanup blob, tên giọng đã lưu và vị trí alert. Review không xác nhận chất giọng bằng tai.

| Kiểm tra | Kết quả |
| --- | --- |
| `npm run typecheck` | PASS |
| Unit `production-ai`, API `production`, integration `production` | 140/140 PASS, provider được mock |
| Sites `build-site.mjs` | PASS; còn cảnh báo phân loại route của Vinext đã có từ trước |
| E2E Speechify + WaveNet tiếng Việt + Gemini preview | 14/14 PASS, desktop/mobile, 48,5 giây, QA cục bộ |
| `git diff 44aa760 --check` | PASS |

Ca E2E mới: bắt đầu với audio Thanh Diệp; đổi sang Khánh/Dung/An Nhiên, xác nhận `prepare_audio.voice`, player cũ biến mất khi đang tạo và player mới hiện tên giọng đã lưu. Mẫu nghe thử gửi đúng cả bốn voice ID, không giữ player của lựa chọn trước. Ca lỗi kiểm tra tọa độ alert nằm dưới nút, lỗi vẫn có sau reload, không hiển thị success cũ cùng lỗi. API từ chối voice rỗng, voice lạ và voice sai dịch vụ.

Lần E2E đầu sau đổi caption có 2 ca thất bại do chạy bundle build cũ; đã build lại đúng source rồi chạy đủ 14 ca thành công. Không sửa kỳ vọng test để bỏ qua lỗi.

## 6. Xuất bản

Bản chẩn đoán v34: source `50c5b0f1f9ffa80f03175bcf14fa0087ec884f94`, deployment `appgdep_6b0ecc479ac881918566db58b9e912ec` thành công. Bản cuối sẽ bỏ chẩn đoán và giữ các thay đổi giao diện đã test; biên nhận được bổ sung sau xuất bản. Không cập nhật GitHub trong tác vụ này.

### Biên nhận bản cuối

- Source: `d1095848b5da972202d08eb5d106f1c22fd718a4`.
- Version **35**: `appgprj_6ad9b1fa20a8819194dda408d0643cf7~appgver_554d5f6213a88191a805fa582e25c214`.
- Deployment `appgdep_6b0ed0430c688191a48e11744cc51534`: **succeeded**, environment revision **33**, giữ audience public.
- [Mở trang quản trị](https://ghien-audio-moi.merindatyolariwin48b.chatgpt.site/admin).
- Biên nhận này bổ sung sau triển khai; không tạo thêm version chỉ vì sửa báo cáo. Các mẫu WAV đối chiếu lưu ngoài repository trong thư mục artifacts cục bộ.
- Checkout active đã fast-forward tới cùng source; xác minh SHA-256 giữ nguyên 11 tệp local khác, không ghi đè thay đổi của chủ dự án.
- Đã mở lại bản công khai: audio chương hiện “Khánh · Nam”; lỗi đã lưu của công việc khác nằm dưới nút Tiếp tục tạo audio (cách đáy nút 20px). Chỉ đọc giao diện, không chạy lại hay phát hành chương thật.
