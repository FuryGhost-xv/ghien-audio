# Tạo audio trực tiếp từ văn bản tiếng Việt — 01/12/2026

## 1. Yêu cầu và cách dùng

Người dùng có nội dung truyện tiếng Việt, muốn dán vào để tạo giọng mà không qua dịch. Trang quản trị → Dịch & lồng giọng có hai lựa chọn:

1. **Tạo audio từ tiếng Việt** (mặc định): chọn truyện/chương, dán văn bản → Tiếp tục chọn giọng → chọn dịch vụ và giọng → Tạo audio → nghe lại → Phát hành chương.
2. **Dịch rồi tạo audio**: chọn ngôn ngữ nguồn, tạo bản dịch, dịch sang tiếng Việt rồi dùng luồng tạo giọng đang có.

Nếu tạo giọng bị ngắt, mở công việc và bấm Tiếp tục tạo audio. Không cần chuẩn bị lại những đoạn đã xong. Nếu sửa nội dung hoặc giọng, nút Tạo lại audio sẽ thay thế audio cũ; chưa được phát hành nội dung mới bằng audio cũ.

## 2. Phát hiện trước khi sửa

Backend đã bỏ qua dịch khi `sourceLanguage === 'Tiếng Việt'`: chép nguyên văn nguồn vào trường nội dung dùng cho TTS, không tạo chunk dịch và không gọi Groq/Gemini dịch. Khó dùng nằm ở giao diện: nút “Tạo bản sản xuất”, “Lưu bản dịch và chuẩn bị tạo giọng”, sau đó còn phải bấm thêm “Tạo toàn bộ audio”. Editor nằm phía dưới nên người dùng dễ bỏ qua.

Đã dùng Ponytail và kiểm tra luồng có sẵn. Không viết lại backend TTS, không thêm loại dự án hoặc bảng riêng.

## 3. Tệp thay đổi và code

### `features/production/components/studio.tsx`

Chế độ được suy ra từ ngôn ngữ, không thêm state trùng lặp:

```tsx
const directAudio = language === 'Tiếng Việt';
```

Hai radio dùng `fieldset`/`legend` và `label` chuẩn. Chọn tiếng Việt đặt `language` thành `Tiếng Việt`; chọn dịch đặt thành `Tiếng Trung` để người dùng đổi ngôn ngữ cần dịch. Nội dung textarea được giữ nguyên khi đổi chế độ. Ô ngôn ngữ chỉ xuất hiện ở chế độ dịch.

```tsx
<fieldset className="production-mode" disabled={creating}>
  <legend>Bạn muốn làm gì?</legend>
  <label><input type="radio" name="production-mode" checked={directAudio} onChange={() => setLanguage('Tiếng Việt')} />Tạo audio từ tiếng Việt</label>
  <label><input type="radio" name="production-mode" checked={!directAudio} onChange={() => setLanguage('Tiếng Trung')} />Dịch rồi tạo audio</label>
</fieldset>
```

Trước đây `prepare()` chỉ lưu nội dung, chia đoạn rồi dừng. Sau sửa, thêm tham số boolean, dùng lại vòng tạo giọng có sẵn:

```tsx
async function prepare(startVoice = false) {
  setBusy('prepare');
  setFailure('');
  try {
    const result = await api<ProductionResponse>('/api/admin/production', {
      action: 'prepare_audio', projectId, translatedText: translated,
      voice,
    });
    setProject(result.project);
    setMessage(result.message || '');
    onChanged();
    if (startVoice) await loop('voice_next');
  } catch (error) {
    setFailure(errorMessage(error));
  } finally {
    setBusy('');
  }
}
```

Nút chỉ bắt đầu tạo giọng ngay khi là nội dung tiếng Việt và dịch vụ giọng đã được cấu hình:

```tsx
onClick={() => void prepare(directAudio && voiceProviders[selectedVoice.provider])}
```

Thiếu key vẫn lưu được nội dung bằng nút “Lưu nội dung”, không gọi TTS. Với công việc đã chia đoạn và không đổi nội dung/giọng, ẩn nút chuẩn bị lại; nút tiếp tục hiện có gọi thẳng `voice_next`, giữ các đoạn đã lưu:

```tsx
const needsPreparation = !project.totalParts || !savedVoice || changedVoice || changedText;
```

Khi mở editor, chuyển focus đến vùng nội dung để dễ tìm bằng chuột lẫn bàn phím:

```tsx
const editorRef = useRef<HTMLElement | null>(null);
useEffect(() => {
  if (project?.id) editorRef.current?.focus();
}, [project?.id]);
```

Section editor có `ref`, `tabIndex={-1}`, `aria-label="Nội dung và audio của chương"`. Chỉ focus khi đổi công việc, không giành focus mỗi lần cập nhật tiến độ. Nội dung tiếng Việt sẵn sàng hiện nhãn “Sẵn sàng” thay vì “Đã dịch”; chỉ đổi nhãn giao diện, không đổi trạng thái lưu trong DB.

### `features/production/server/studio.ts`

Chỉ sửa ba thông báo dùng chung từ “bản dịch” thành “nội dung”. Ví dụ:

```ts
return { project: await readProject(db, projectId), message: `Đã chia nội dung thành ${parts.length} đoạn để tạo giọng.` };
```

Không thay validation, truy vấn, cách chia đoạn, lưu PCM/WAV hoặc phát hành chương.

### `app/globals.css`

Thêm style radio theo màu nền và màu xanh có sẵn, bo góc 8px, tự xuống hàng ở màn hẹp. Không thêm thư viện giao diện hoặc breakpoint mới. Editor có `scroll-margin-top:90px` để tránh header che phần đầu khi đến vùng này.

## 4. Luồng dữ liệu và giới hạn

```text
Dán tiếng Việt → create(sourceLanguage='Tiếng Việt')
  → lưu nội dung, không có chunk dịch
Chọn giọng → Tạo audio
  → prepare_audio: lưu văn bản/giọng, chia đoạn tối đa 1.000 ký tự
  → voice_next tuần tự: tạo từng đoạn chưa hoàn tất
  → gọi tiếp để ghép WAV → AUDIO_READY
Nghe lại → Phát hành chương
```

Trường API/DB vẫn tên `translatedText`/`translated_text` để dùng lại cấu trúc hiện tại; trong nhánh tiếng Việt nó chứa nội dung gốc, không có lời gọi dịch. Không thêm migration, bảng, biến môi trường, dependency hoặc nhà cung cấp. Quyền ADMIN, kiểm tra Origin, giới hạn nội dung, bảo vệ phát hành vẫn do backend đang có thực hiện.

Giới hạn hiện có: nhập mới tối đa 20.000 ký tự; biên tập trước TTS tối đa 30.000; audio là WAV. Cần giữ tab mở trong lúc tạo, có thể tiếp tục từ đoạn chưa xong nếu bị ngắt. Lần này kiểm thử bằng provider giả lập để dành quota thật cho người dùng tự test.

## 5. Review và kiểm thử

Agent `speechify_api_contract` đọc backend trước khi sửa và review độc lập diff cuối. Phát hiện một lỗi: khi công việc tiếng Việt dùng giọng cũ không còn trong danh sách, nút chuẩn bị lại bị ẩn. Đã thêm `!savedVoice` vào `needsPreparation` và ca E2E tương ứng. Review lại không còn finding cần sửa. Agent chỉ review tĩnh; các lệnh bên dưới do root chạy.

| Lệnh | Kết quả |
|---|---|
| `npm run typecheck` | PASS |
| `npm test -- tests/integration/production.test.ts tests/api/production.test.ts --reporter=dot` | PASS: 2 tệp, 25 tests |
| `node <Sites plugin>/scripts/build-site.mjs` | PASS; Vinext vẫn báo static classification chưa nhận diện hết route |
| `npm run test:e2e -- tests/e2e/speechify.spec.ts tests/e2e/full-coverage.spec.ts --grep 'E-SPEECHIFY\|E-WAVENET-VI'` | PASS: 10/10 desktop/mobile, 43,1 giây |
| `git diff --check` | PASS |

`tests/e2e/speechify.spec.ts` dùng lại test có sẵn rồi mở rộng: hai chế độ giữ văn bản khi đổi qua lại; tiếng Việt chạy với cấu hình dịch=false; tạo 2 đoạn, lỗi quota sau đoạn đầu, mở lại và tiếp tục không gọi prepare lần hai; gọi thêm bước ghép WAV; sửa văn bản khóa phát hành rồi tạo lại; giọng cũ vẫn có nút tạo lại; thiếu key vẫn lưu nội dung. Ca ngoại ngữ xác nhận vẫn gọi dịch rồi chuẩn bị giọng theo cách cũ. `tests/e2e/full-coverage.spec.ts` chỉ cập nhật selector của ca tiếng Việt/WaveNet bị đổi nhãn.

Tất cả E2E chạy localhost với `.qa/state` dùng một lần, provider giả lập và không gọi dịch vụ thật. Không dùng quota Speechify hoặc thêm chương lên web công khai trong lần kiểm thử này. Người dùng sẽ tự test nội dung thật sau xuất bản.

Giới hạn cũ: chuyển sang công việc khác trong lúc tạo không hủy vòng đang chạy; nên chờ công việc hiện tại xong hoặc giữ nguyên tab. Không bổ sung cơ chế queue nền hay hủy tác vụ trong yêu cầu này. Không tuyên bố có cải thiện hiệu năng đo được; thay đổi chủ yếu giảm thao tác và làm rõ luồng.

## 6. Triển khai và Git

Bản sửa được đóng gói để xuất bản qua source nội bộ của Site đang active. Không cập nhật GitHub trong tác vụ này. Báo cáo Speechify trước đó có phần biên nhận triển khai bổ sung từ lượt trước, được giữ nguyên cùng source nội bộ. Biên nhận triển khai và đồng bộ checkout được bổ sung sau xuất bản.

- Source nội bộ: `44aa760cbd0fc48c3f7b44e2c198ff851045c388`.
- Saved version **33**: `appgprj_6ad9b1fa20a8819194dda408d0643cf7~appgver_da8ab4be64008191866598ea7ea5825c`.
- Deployment `appgdep_6b0e8255e6588191a6c361ce64f8e68d`: **succeeded**, environment revision **33**, giữ chế độ public.
- [Trang quản trị công khai](https://ghien-audio-moi.merindatyolariwin48b.chatgpt.site/admin) đã mở và xác minh có tiêu đề “Tạo audio từ văn bản tiếng Việt”, hai lựa chọn, ô văn bản và nút “Tiếp tục chọn giọng”. Speechify hiện đã có cấu hình.
- Không bấm tạo/chạy TTS trên dữ liệu thật trong lần bàn giao này. Tab để sẵn cho người dùng tự thử. Biên nhận được bổ sung sau xuất bản, không tạo version mới chỉ để cập nhật báo cáo.
