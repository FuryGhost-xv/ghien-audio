# Ghiền Audio · Nhiều giọng đọc trong một chương

## Cách sử dụng

Trong quản trị, mở **Quản lý truyện → Chỉnh sửa → Chương audio**, rồi sửa hoặc thêm chương. Bấm **Thêm giọng đọc** cho từng bản, nhập tên như “Nam Minh” hoặc “Hoài My”, chọn file và lưu chương. Mỗi file dùng giới hạn hiện có, MP3 hoặc WAV PCM 16-bit tối đa 50 MB. Một chương có tối đa 10 giọng. Hàng đầu tiên là bản mặc định. Khi bỏ hàng đầu, bản còn lại ở đầu danh sách trở thành mặc định sau khi lưu.

Trên trang truyện, chương có một file hiện tên giọng. Chương có nhiều file hiện ô chọn riêng. Chọn giọng khác sẽ phát bản đó từ đầu, vì các bản thu có thể có mốc thời gian khác nhau. Khi vào lại chương từ lịch sử, website dùng bản vừa nghe nếu file đó còn tồn tại và khôi phục đúng vị trí của bản đó. Tự chuyển chương dùng giọng mặc định của chương kế tiếp.

Với audio cũ, tên giọng lấy từ tên đã có ở thông tin truyện nếu chương chưa có tên riêng. Nếu cả hai chưa có, website hiện “Chưa rõ người đọc”. Quản trị viên có thể đặt tên cho file cũ ngay trong form mà không tải lại.

## Sơ đồ luồng

```mermaid
sequenceDiagram
    actor Admin as Quản trị viên
    participant Form as Form chương
    participant API as API Ghiền Audio
    participant R2 as Kho file audio
    participant D1 as Database
    actor Reader as Người nghe
    participant Page as Trang truyện và trình phát

    Admin->>Form: Nhập tên từng giọng và chọn file
    loop Mỗi file mới được chọn
        Form->>API: Tải lên audio của chương
        API->>R2: Lưu file đã kiểm tra
        API-->>Form: Trả mã file
    end
    Form->>API: Lưu chương và danh sách giọng
    API->>API: Kiểm tra quyền, file, trạng thái và phiên bản
    API->>D1: Lưu giọng đầu làm mặc định, lưu các giọng còn lại
    API-->>Form: Xác nhận lưu
    Reader->>Page: Mở trang truyện
    Page->>API: Đọc chương và giọng đã công khai
    API->>D1: Đọc chương cùng danh sách giọng
    alt Chương có một giọng
        Page-->>Reader: Hiện tên giọng
    else Chương có nhiều giọng
        Page-->>Reader: Hiện ô chọn giọng
        Reader->>Page: Chọn giọng muốn nghe
    end
    Page->>API: Đọc đúng file khi phát
    API->>D1: Xác minh chương công khai và file thuộc chương
    API->>R2: Đọc file audio
    API-->>Page: Trả audio cho trình phát
```

## Code đã chỉnh

### Lưu dữ liệu chương

Trong `features/admin/server/admin-chapters.ts`, code cũ chỉ lấy một file.

```ts
const key = input.audioKey ?? previous?.audio_key ?? '';
let duration = old?.durationSeconds ?? 0;
```

Code mới tách giọng đầu và các giọng bổ sung.

```ts
const [primary, ...extraVoices] = voices;
const key = primary?.audioKey ?? '';
const duration = primary?.durationSeconds ?? 0;
```

File đầu vẫn nằm trong cột `chapters.audio_key`. Tên của nó nằm trong `data.voiceName`, thời lượng nằm trong `data.durationSeconds`. Mỗi phần tử trong `data.extraVoices` có tên, mã file và thời lượng. Cách này giữ được bộ đếm chương, xếp hạng, lịch sử, dữ liệu cũ và API xuất bản hiện có. Tổng thời lượng của truyện tính mỗi chương theo bản mặc định. Tất cả file nằm cùng kho R2 đang dùng, không thêm bảng, migration, biến môi trường, dependency hay dịch vụ. Ghi dữ liệu chương và cập nhật số liệu truyện vẫn dùng cùng batch D1 có kiểm tra phiên bản.

API kiểm tra mã file mới thuộc chương và do tài khoản quản trị đang thao tác tải lên. Các file đã gắn vào chương có thể được đặt tên hoặc giữ nguyên bởi quản trị viên khác. Bỏ giọng chỉ gỡ liên kết khỏi chương, chưa xóa file trong kho. File của bản nháp và chương sắp ra mắt chỉ có thể nghe trước từ trang quản trị. API công khai kiểm tra truyện đang hiển thị, chương đã xuất bản và mã file nằm trong danh sách của chương.

### Chọn file để phát

`features/listening/components/player-context.tsx` trước đây nhận ra chương đang chơi bằng riêng mã chương. Nay mã chương và URL bản thu cùng quyết định có cần nạp audio mới hay không.

```ts
const voice = chapter.voices?.find(item => item.audioUrl === preferredUrl);
const selected = voice ? { ...chapter, audioUrl: voice.audioUrl, durationSeconds: voice.durationSeconds, voiceName: voice.name } : chapter;
if (sameChapter && track.chapter.audioUrl === selected.audioUrl) {
  if (start !== undefined && audio.current) audio.current.currentTime = start;
  void audio.current?.play().catch((cause: unknown) => setError(errorMessage(cause)));
  return;
}
```

Đổi giọng đặt lại mốc vị trí phát nhưng vẫn dùng mã chương cũ. Thời gian phát thực tế được cộng trên cùng chương để áp dụng mốc 3 phút. Việc chọn giọng không tự tạo lượt nghe.

| Tệp | Phần chịu trách nhiệm |
| --- | --- |
| `features/admin/components/admin-novel-editor.tsx` | Thêm, bỏ, đặt tên, chọn file và nghe trước trên form chương. Dùng lại uploader, tải tuần tự. Nếu tải file sau thất bại, form giữ mã file đã tải thành công để thử lưu lại. |
| `features/admin/server/admin-chapters.ts`, `features/admin/types.ts` | Nhận danh sách giọng, xác minh file, lưu cùng chương và chọn bản nghe trước theo thứ tự. |
| `features/novels/types.ts`, `features/novels/server/serialization.ts`, `features/novels/server/read-model.ts` | Ghép bản cũ với bản bổ sung, trả tên, URL và thời lượng cho trang chi tiết. |
| `features/novels/server/media.ts` | Trả file của giọng đã được công khai, hỗ trợ đọc theo từng đoạn của file để phát và tua. |
| `features/novels/components/novel-detail.tsx`, `app/globals.css` | Hiện tên nếu một giọng, hiện ô chọn nếu nhiều giọng. |
| `features/listening/components/player-context.tsx`, `features/listening/components/listening.tsx`, `features/listening/components/player.tsx` | Phát đúng file, giữ tên trên trình phát và phục hồi vị trí theo file trong lịch sử. |

## Rà mã và xác nhận

- Trong lúc rà, tên giọng duy nhất được đặt ngoài dòng thông tin vốn bị ẩn trên desktop. Rà thêm nhánh đổi nguồn trong cùng chương và nhánh đọc media công khai của chương nháp.
- Kiểm tra kiểu dữ liệu, kiểm tra lint và build là các bước kiểm tra mã và đóng gói. Theo yêu cầu, không thêm hoặc chạy bộ test chức năng, không phát audio thử hay tạo chương thử trên web công khai.
- Cách kiểm tra thủ công dự kiến là đặt hai file có giọng dễ phân biệt ở chương 1 và một file ở chương 2. Trang chương 1 có ô chọn và đổi đúng file. Chương 2 chỉ hiện tên. Phần nghe trước của quản trị cho phép phát từng file trước khi công khai chương.
- Nguồn ban đầu là Sites v43 tại `cff5ecf416c1828dabd144e9b48b8596c5b6f29a`. Kho GitHub tách riêng khỏi kho dùng để xuất bản Sites.

Kết quả đóng gói: `npm run typecheck`, `npm run lint` và `build-site.mjs` đều thoát với mã 0. `git diff --check` không báo lỗi.
