# Tính lượt khi quay lại nghe tiếp

Một lần nghe được tính khi đã phát **120 giây nội dung** hoặc nghe trọn chương. Ở tốc độ 1×, cần 2 phút nghe. Ở tốc độ 2×, cần 1 phút nghe. Thời lượng nội dung đã phát được lưu trong **Lịch sử nghe** để cộng tiếp khi quay lại. Sau khi lượt đã được tính, nghe tiếp từ vị trí đã lưu vẫn giữ nguyên tổng. Mỗi lần phát lại từ đầu sau khi kết thúc là một lần nghe mới.

## Code đã sửa

Trong `features/listening/components/player-context.tsx`, bộ đếm cũ giữ thời gian nghe và mã lần phát trong bộ nhớ của trang. Khi người dùng thoát web, lịch sử chỉ giữ vị trí audio. Vị trí có thể thay đổi do tua hoặc tốc độ phát, nên không đủ để suy ra thời gian đã nghe.

Sau thay đổi, bản ghi tiến độ trong `features/listening/types.ts` lưu thêm `listeningRun`. Nó chứa mã lần phát, số giây đã nghe, mốc đã nghe liền từ đầu chương và trạng thái đã gửi lượt. Trình phát lấy mẫu trước khi lưu, dùng lại lần phát đó khi khôi phục đúng chương và vị trí.

```tsx
const LISTEN_SECONDS = 120;
```

```tsx
const progress = readLocalProgress().find(item =>
  item.chapter.id === saved.chapter.id && item.chapter.audioUrl === saved.chapter.audioUrl
  && item.positionSeconds === pendingSeek.current);
listeningRun.current = progress?.listeningRun ?? null;
```

Khi bấm **Tiếp tục nghe** trong **Lịch sử nghe**, trình phát lấy cả vị trí và lần phát từ cùng bản ghi. Việc đóng hoặc ẩn trang sử dụng luồng lưu tiến độ hiện có. `app/privacy/page.tsx` ghi mốc 2 phút nội dung hoặc nghe trọn chương.

### Đo thời lượng ở các tốc độ phát

Bản 58 chia chênh lệch vị trí audio cho tốc độ phát. Code trước khi sửa dùng phép tính sau.

```tsx
const elapsed = (element.currentTime - previous.position) / previous.rate;
```

Code hiện tại lấy chênh lệch vị trí audio trực tiếp. Ở tốc độ 2×, sau 30 giây nghe, vị trí audio tiến thêm 60 giây và lần nghe được cộng 60 giây nội dung.

```tsx
const contentSeconds = element.currentTime - previousPosition;
if (!Number.isFinite(contentSeconds) || contentSeconds <= 0) return;
run.seconds += contentSeconds;
```

Lúc bắt đầu tua, trình phát xóa mẫu vị trí cũ. Khi tua xong, nó lấy vị trí mới làm mốc đo, giữ số giây đã tích lũy trước đó. Ví dụ, nghe 1 phút ở 1× rồi đổi sang 2× thì cần nghe thêm 30 giây để phát đủ 2 phút nội dung.

## Cách tránh cộng trùng

Khi đủ điều kiện, trình phát đánh dấu `sent` và gửi qua hàng đợi hiện có. Sau khi người dùng quay lại, trạng thái đó chặn việc gửi thêm cho cùng lần phát. Nếu mạng ngắt khiến hàng đợi phải gửi lại, máy chủ vẫn nhận cùng mã lần phát và khóa duy nhất trong cơ sở dữ liệu giữ một bản ghi.

```tsx
if (!track || !run || run.sent) return;
run.sent = true;
void recordDeviceCompletion(track.novel.id, track.chapter.id, run.id)
  .catch(() => setSyncNote('Chưa cập nhật được lượt nghe.'));
```

## Sequence diagram theo từng tình huống

Một lần nghe đủ điều kiện khi phát đủ **120 giây nội dung** hoặc nghe trọn chương. Mỗi tab lấy số giây đã lưu từ **Lịch sử nghe** rồi cộng phần nội dung nó phát tiếp. Hai tab giữ bộ đếm riêng. Các ví dụ ở mục 1–9 dùng tốc độ 1×, nên thời gian người dùng nghe bằng thời lượng nội dung phát được.

### 1. Lưu tiến độ khi dừng hoặc thoát web

```mermaid
sequenceDiagram
    actor U as Người nghe
    participant P as Trình phát
    participant H as Lịch sử nghe trên trình duyệt

    U->>P: Phát chương từ đầu
    P->>P: Tạo mã lần nghe A và đo thời gian phát
    loop Mỗi 10 giây khi đang phát
        P->>H: Lưu vị trí audio, thời gian đã nghe, mã A và trạng thái gửi
    end
    U->>P: Bấm tạm dừng, ẩn trang hoặc thoát web
    P->>P: Lấy mẫu phần audio vừa phát
    P->>H: Cập nhật cùng bản ghi tiến độ của chương
```

### 2. Nghe 1 phút, thoát web, quay lại nghe thêm 1 phút

```mermaid
sequenceDiagram
    actor U as Người nghe
    participant P as Trình phát
    participant H as Lịch sử nghe
    participant Q as Hàng đợi gửi lượt
    participant A as API lượt nghe
    participant D as Cơ sở dữ liệu

    U->>P: Bấm Tiếp tục nghe trên cùng trình duyệt
    P->>H: Đọc bản ghi của chương
    H-->>P: Vị trí audio, 60 giây đã nghe, mã A và trạng thái chưa gửi
    U->>P: Nghe thêm 60 giây
    P->>P: Đạt 120 giây và đánh dấu đã gửi
    P->>Q: Đưa lượt mang mã A vào hàng đợi
    Q->>A: Gửi mã truyện, mã chương và mã A
    A->>D: Ghi bản ghi cho mã A rồi tính lại tổng lượt của truyện
    D-->>A: Có thêm một bản ghi lượt nghe
```

### 3. Quay lại sau khi lượt đã được ghi nhận

```mermaid
sequenceDiagram
    actor U as Người nghe
    participant P as Trình phát
    participant H as Lịch sử nghe

    U->>P: Dừng ở phút 5 sau khi đã được tính một lượt
    P->>H: Lưu vị trí ở phút 5, mã A và trạng thái đã gửi
    U->>P: Quay lại và bấm Tiếp tục nghe
    H-->>P: Khôi phục vị trí ở phút 5, mã A và trạng thái đã gửi
    P->>P: Phát tiếp và bỏ qua bước gửi lượt mới
    Note over P,H: Lần nghe A vẫn được tính một lượt.
```

### 4. Hai tab cùng mã, mỗi tab nghe thêm 1 phút từ mốc 0

```mermaid
sequenceDiagram
    participant T1 as Tab 1
    participant T2 as Tab 2
    participant H as Lịch sử nghe

    T1->>H: Đọc bản ghi đã lưu của chương
    H-->>T1: Mã A và 0 giây đã nghe
    T2->>H: Đọc cùng bản ghi
    H-->>T2: Mã A và 0 giây đã nghe
    par Tab 1 nghe thêm 60 giây
        T1->>T1: Bộ đếm của tab đạt 60 giây
    and Tab 2 nghe thêm 60 giây
        T2->>T2: Bộ đếm của tab đạt 60 giây
    end
    Note over T1,T2: Hai bộ đếm chạy riêng.<br/>Nếu cả hai chưa nghe trọn chương thì chưa tính lượt.
```

### 5. Hai tab cùng mã, cả hai đạt 2 phút rồi cùng gửi

```mermaid
sequenceDiagram
    participant T1 as Tab 1
    participant T2 as Tab 2
    participant H as Lịch sử nghe
    participant A as API lượt nghe
    participant D as Cơ sở dữ liệu

    T1->>H: Đọc bản ghi của chương
    H-->>T1: Mã A và 60 giây đã nghe
    T2->>H: Đọc cùng bản ghi
    H-->>T2: Mã A và 60 giây đã nghe
    par Tab 1 nghe thêm 60 giây
        T1->>A: Đạt 120 giây và gửi mã A
    and Tab 2 nghe thêm 60 giây
        T2->>A: Đạt 120 giây và gửi cùng mã A
    end
    A->>D: Ghi mã A cho yêu cầu đầu tiên rồi tính lại tổng
    D-->>A: Có một bản ghi mang mã A
    A->>D: Yêu cầu sau gặp mã A đã có và tính lại tổng
    D-->>A: Vẫn có một bản ghi mang mã A
    Note over A,D: Truyện tăng đúng một lượt.
```

Cơ sở dữ liệu có khóa duy nhất cho mã lần nghe. Yêu cầu trùng mã có thể cập nhật thời điểm ghi nhận của bản ghi hiện có. API tính lại tổng từ các bản ghi của chương đã xuất bản trong cùng giao dịch với thao tác ghi lượt. Xem [API ghi nhận lượt nghe](../features/listening/server/listening-completions.ts) và [migration tạo khóa duy nhất](../drizzle/0018_listening_playbacks.sql).

### 6. Hai tab phát từ đầu độc lập

```mermaid
sequenceDiagram
    actor U as Người nghe
    participant T1 as Tab 1
    participant T2 as Tab 2
    participant A as API lượt nghe
    participant D as Cơ sở dữ liệu

    U->>T1: Phát từ đầu, tạo mã A
    U->>T2: Phát từ đầu độc lập, tạo mã B
    T1->>A: Gửi mã A khi đủ điều kiện
    A->>D: Ghi mã A rồi tính lại tổng
    T2->>A: Gửi mã B khi đủ điều kiện
    A->>D: Ghi mã B rồi tính lại tổng
    Note over A,D: Có hai bản ghi với hai mã riêng. Truyện tăng hai lượt.
```

### 7. Nghe trọn chương ngắn dưới 2 phút

Ví dụ chương dài **90 giây**, phát từ đầu đến cuối ở tốc độ 1×.

```mermaid
sequenceDiagram
    actor U as Người nghe
    participant P as Trình phát
    participant H as Lịch sử nghe
    participant Q as Hàng đợi gửi lượt
    participant A as API lượt nghe
    participant D as Cơ sở dữ liệu

    U->>P: Phát chương 90 giây từ đầu
    P->>P: Tạo mã A và theo dõi phần audio đã nghe
    P->>P: Chương kết thúc, thời gian phát thực tế là 90 giây
    P->>P: Xác nhận đã nghe liền từ đầu đến cuối
    P->>Q: Đánh dấu đã gửi và đưa mã A vào hàng đợi
    Q->>A: Gửi mã lần nghe A
    P->>H: Lưu vị trí cuối chương và kết thúc lần nghe
    A->>D: Ghi mã A rồi tính lại tổng lượt của truyện
    Note over A,D: Truyện tăng một lượt theo điều kiện nghe trọn chương.
```

### 8. Tua gần cuối rồi nghe hết khi chưa đủ 2 phút

Ví dụ chương dài **3 phút**. Người dùng nghe 30 giây đầu, tua đến **2:30** rồi nghe 30 giây cuối ở tốc độ 1×.

```mermaid
sequenceDiagram
    actor U as Người nghe
    participant P as Trình phát
    participant H as Lịch sử nghe

    U->>P: Phát chương từ đầu và nghe 30 giây
    P->>P: Ghi nhận 30 giây nghe thực tế, đã nghe liền tới 0:30
    U->>P: Tua từ 0:30 đến 2:30
    P->>P: Đặt lại mốc lấy mẫu tại vị trí mới
    U->>P: Nghe thêm 30 giây cuối
    P->>P: Chương kết thúc với 60 giây nghe thực tế
    P->>P: Kiểm tra và thấy đoạn từ 0:30 đến 2:30 chưa được nghe
    P->>H: Lưu vị trí cuối chương và kết thúc lần nghe
    Note over P,H: Cả hai điều kiện đều chưa đạt. Truyện tăng 0 lượt.
```

Cả hai tình huống đều đi qua sự kiện kết thúc audio trong [trình phát](../features/listening/components/player-context.tsx). Trình phát xét phần audio đã nghe liền từ đầu chương để quyết định điều kiện nghe trọn. Đoạn tua qua đóng góp 0 giây vào mốc 120 giây.

### 9. Nghe 1 phút, tua gần cuối rồi nghe thêm 1 phút

Ví dụ chương dài **10 phút**, phát ở tốc độ **1×**. Người dùng nghe từ **0:00 đến 1:00**, tua đến **8:30**, rồi nghe tiếp đến **9:30** trong cùng lần phát.

```mermaid
sequenceDiagram
    actor U as Người nghe
    participant P as Trình phát
    participant Q as Hàng đợi gửi lượt
    participant A as API lượt nghe
    participant D as Cơ sở dữ liệu

    U->>P: Phát từ đầu và nghe đến 1:00
    P->>P: Mã A có 60 giây nghe thực tế
    U->>P: Tua từ 1:00 đến 8:30
    P->>P: Đặt lại mốc lấy mẫu tại 8:30, giữ 60 giây đã nghe
    U->>P: Nghe thêm từ 8:30 đến 9:30
    P->>P: Tổng thời gian của mã A đạt 120 giây
    P->>Q: Đánh dấu đã gửi và đưa mã A vào hàng đợi
    Q->>A: Gửi mã A cùng mã chương và mã truyện
    A->>D: Ghi lượt cho mã A rồi tính lại tổng của truyện
    D-->>A: Có thêm một bản ghi lượt nghe
    U->>P: Tiếp tục nghe đến hết chương
    P->>P: Kết thúc lần nghe đã được ghi nhận
    Note over P,D: Truyện tăng đúng một lượt cho mã A.
```

Tại **9:30**, lần phát đủ điều kiện vì **60 giây nội dung trước khi tua + 60 giây nội dung sau khi tua = 120 giây nội dung**. Đoạn bị tua qua đóng góp 0 giây. Trình phát gửi lượt ngay khi chạm mốc, và tổng của truyện tăng khi máy chủ ghi nhận mã A.

### 10. Nghe ở tốc độ 2× rồi tua gần cuối

```mermaid
sequenceDiagram
    actor U as Người nghe
    participant P as Trình phát
    participant A as API lượt nghe
    participant D as Cơ sở dữ liệu

    U->>P: Nghe 30 giây ở 2×, audio chạy từ 0:00 tới 1:00
    P->>P: Tích lũy 60 giây nội dung cho mã A
    U->>P: Tua tới 8:30
    P->>P: Giữ 60 giây đã tích lũy, đặt mẫu mới tại 8:30
    U->>P: Nghe thêm 30 giây ở 2×, audio chạy tới 9:30
    P->>P: Đạt 120 giây nội dung sau 60 giây nghe
    P->>A: Gửi mã A qua hàng đợi
    A->>D: Lưu lượt theo mã A rồi tính lại tổng
    Note over A,D: Truyện tăng một lượt khi ghi nhận mã A.
```

### 11. Nghe 1 phút ở 1×, tua gần cuối rồi đổi sang 2×

Ví dụ chương dài **10 phút**. Người dùng nghe từ **0:00 đến 1:00** ở tốc độ 1× rồi tua đến **8:30**.

```mermaid
sequenceDiagram
    actor U as Người nghe
    participant P as Trình phát
    participant A as API lượt nghe
    participant D as Cơ sở dữ liệu

    U->>P: Nghe 60 giây ở 1×, từ 0:00 đến 1:00
    P->>P: Mã A đã tích lũy 60 giây nội dung
    U->>P: Tua đến 8:30 và chọn tốc độ 2×
    P->>P: Giữ 60 giây tích lũy, lấy 8:30 làm mốc phát tiếp
    U->>P: Nghe thêm 30 giây ở 2×, tới vị trí 9:30
    P->>P: Cộng 60 giây nội dung, tổng đạt 120 giây
    P->>A: Gửi mã A qua hàng đợi ngay khi đủ điều kiện
    A->>D: Ghi một lượt theo mã A rồi tính lại tổng
    Note over A,D: Truyện tăng một lượt khi máy chủ ghi nhận mã A.
```

Ở 2×, **30 giây nghe** phát được **60 giây nội dung** còn thiếu. Phần đã nghe ở 1× giữ nguyên 60 giây và đoạn tua qua đóng góp 0 giây. Nếu điểm tua cách cuối chương dưới 60 giây nội dung thì nghe hết phần còn lại vẫn chưa đạt mốc 120 giây.

### 12. Nghe 30 giây ở 2×, thoát web rồi nghe tiếp ở 1×

Ví dụ người dùng bắt đầu từ đầu một chương dài hơn 2 phút, nghe 30 giây ở tốc độ 2× rồi mở lại web trên cùng trình duyệt.

```mermaid
sequenceDiagram
    actor U as Người nghe
    participant P as Trình phát
    participant H as Lịch sử nghe
    participant A as API lượt nghe
    participant D as Cơ sở dữ liệu

    U->>P: Phát từ đầu và nghe 30 giây ở 2×
    P->>P: Audio tới 1:00, mã A có 60 giây nội dung
    U->>P: Thoát web
    P->>H: Lưu vị trí 1:00, 60 giây nội dung, mã A và trạng thái chưa gửi

    U->>P: Mở lại web, chọn 1× và bấm Tiếp tục nghe
    P->>H: Khôi phục lần nghe của chương
    H-->>P: Vị trí 1:00, 60 giây nội dung và cùng mã A
    U->>P: Nghe thêm 60 giây ở 1×
    P->>P: Audio tới 2:00, tổng đạt 120 giây nội dung
    P->>A: Gửi cùng mã A qua hàng đợi
    A->>D: Ghi một lượt cho mã A rồi tính lại tổng
    Note over A,D: Truyện tăng một lượt khi máy chủ ghi nhận mã A.
```

Ở lần nghe đầu, **30 giây ở 2×** phát được **60 giây nội dung**. Lịch sử lưu số giây nội dung đã tích lũy, nên khi đổi sang 1× người nghe chỉ cần phát thêm **60 giây** để đạt mốc. Nếu nghe trọn một chương ngắn trước mốc này thì lượt được ghi nhận lúc kết thúc chương.

## Code xử lý tình huống 2× rồi nghe tiếp ở 1×

Phần này đối chiếu với mã của bản 59, commit `ce15eba0dc79af7890ef7de8a36a235714734871`. Ví dụ dùng cùng chương, cùng trình duyệt và cùng hồ sơ Ghiền Audio, với tiến độ được lưu khi thoát web.

| Thao tác | Vị trí audio | Nội dung đã tích lũy |
| --- | --- | --- |
| Nghe 30 giây ở 2× từ đầu chương | 1:00 | 60 giây |
| Thoát web rồi khôi phục lần nghe | 1:00 | 60 giây |
| Chọn 1× và nghe tiếp 60 giây | 2:00 | 120 giây, đủ điều kiện gửi lượt |

### 1. Trình phát đo nội dung đã phát

Mỗi sự kiện `timeupdate` chuyển vị trí hiện tại của audio vào `sampleListening()`. Ở 2×, vị trí audio tăng khoảng 60 giây sau 30 giây nghe. Hàm lấy chênh lệch giữa hai vị trí phát để cộng trực tiếp vào `run.seconds`. Trước đây phép tính chia thêm cho tốc độ phát. Bản 59 bỏ phép chia để giữ cùng một đơn vị là giây nội dung. [Trình phát và bộ đếm](../features/listening/components/player-context.tsx#L107)

```tsx
playbackSample.current = element.currentTime;
const contentSeconds = element.currentTime - previousPosition;
if (!Number.isFinite(contentSeconds) || contentSeconds <= 0) return;
run.seconds += contentSeconds;
```

Khi tua, `onSeeking` xóa mẫu vị trí cũ và `onSeeked` lấy mẫu mới nếu audio đang phát. Số giây đã tích lũy vẫn nằm trong `run.seconds`. [Sự kiện tua audio](../features/listening/components/player-context.tsx#L372)

### 2. Lưu mã lần nghe cùng tiến độ

`save()` lấy nốt mẫu phát trước khi lưu rồi ghi tiến độ vào `localStorage`. Bản ghi gồm vị trí phát và `listeningRun`. Trình phát lưu định kỳ mỗi 10 giây khi đang phát, đồng thời gọi lưu khi người dùng bấm tạm dừng, ẩn trang hoặc rời trang. [Hàm lưu tiến độ](../features/listening/components/player-context.tsx#L122) · [Các sự kiện lưu](../features/listening/components/player-context.tsx#L190)

```tsx
export type ListeningRun = { id: string; seconds: number; playedThrough: number; sent: boolean };
```

`id` nhận diện lần nghe. `seconds` giữ số giây nội dung đã phát. `playedThrough` theo dõi phần nội dung đã nghe liền từ đầu để xét điều kiện nghe trọn chương. `sent` đánh dấu lượt đã đi vào luồng gửi. [Kiểu dữ liệu lưu trong lịch sử](../features/listening/types.ts#L6)

### 3. Khôi phục lịch sử rồi đổi về 1×

Khi mở lại trang, trình phát ghép bản ghi lịch sử với chương, URL audio và vị trí đã lưu. Khi mở một chương dở từ **Lịch sử nghe**, nút **Tiếp tục nghe** gọi `player.play()`. Hàm này lấy cùng bản ghi cho vị trí phát và `listeningRun` khi tiếp tục cùng audio. [Khôi phục trình phát](../features/listening/components/player-context.tsx#L170) · [Nút Tiếp tục nghe](../features/listening/components/listening.tsx#L34) · [Khôi phục chương khi chọn từ danh sách](../features/listening/components/player-context.tsx#L264)

```tsx
const progress = readLocalProgress().find(item =>
  item.chapter.id === saved.chapter.id && item.chapter.audioUrl === saved.chapter.audioUrl
  && item.positionSeconds === pendingSeek.current);
listeningRun.current = progress?.listeningRun ?? null;
```

Khi người nghe chọn 1×, `setSpeed()` cập nhật tốc độ của audio. Phần đã tích lũy vẫn là 60 giây nội dung. Từ vị trí 1:00, nghe thêm 60 giây ở 1× đưa audio đến 2:00 và bộ đếm lên 120 giây. [Đổi tốc độ phát](../features/listening/components/player-context.tsx#L302)

```tsx
const setSpeed = (value: number) => {
  setSpeedState(value);
  if (audio.current) audio.current.playbackRate = value;
};
```

### 4. Gửi lượt và tính lại tổng trong cơ sở dữ liệu

Khi `run.seconds >= LISTEN_SECONDS` với `LISTEN_SECONDS = 120`, trình phát gọi `finishListen()`. Hàm kiểm tra `run.sent`, đánh dấu lượt đã gửi và chuyển mã của lần nghe vào hàng đợi. Khi nghe trọn chương, xử lý kết thúc audio cũng gọi cùng hàm này. [Điều kiện gửi lượt](../features/listening/components/player-context.tsx#L98) · [Xử lý hết chương](../features/listening/components/player-context.tsx#L383)

```tsx
if (!track || !run || run.sent) return;
run.sent = true;
void recordDeviceCompletion(track.novel.id, track.chapter.id, run.id)
  .catch(() => setSyncNote('Chưa cập nhật được lượt nghe.'));
```

Hàng đợi gửi `novelId`, `chapterId`, `playbackId` và thời điểm ghi nhận đến `POST /api/listening/completed`. API kiểm tra chương thuộc truyện công khai, đã xuất bản và có audio. Cơ sở dữ liệu ghi một bản ghi cho mỗi mã, sau đó tính lại `listeningCount` bằng số bản ghi thuộc các chương đã xuất bản của truyện. Việc ghi và tính tổng nằm trong cùng một `db.batch`. Hai tab gửi cùng mã hoặc hàng đợi gửi lại sau lỗi mạng đều dùng chung khóa chống trùng. [Hàng đợi gửi lượt](../features/listening/client/completion-sync.ts#L27) · [API ghi và tính tổng](../features/listening/server/listening-completions.ts#L8) · [Khóa duy nhất cho mã lần nghe](../drizzle/0018_listening_playbacks.sql#L20)

### Phạm vi đã kiểm chứng

Bài Playwright của bản 59 kiểm tra lưu và khôi phục tiến độ ở 2×, giữ nguyên tổng tại 119 giây nội dung, cộng đúng một lượt ở 120 giây và tránh cộng trùng sau khi mở lại. Kịch bản đổi từ 2× sang 1× được đối chiếu qua `setSpeed()`, `sampleListening()` và dữ liệu khôi phục. Bài kiểm thử hiện có chạy ở 2× trong cả hai phần phát. [Bài kiểm thử trình phát](../tests/e2e/website.spec.ts#L219)

## Review

- Dùng chung lịch sử tiến độ và hàng đợi gửi lượt hiện có. Thay đổi không cần thư viện, cấu hình dịch vụ hay migration.
- Rà soát việc tua và đóng trang giữa hai sự kiện cập nhật audio. Phép đo vẫn bỏ qua đoạn tua và lấy nốt mẫu phát hợp lệ trước khi ghi tiến độ.
- Việc cộng dồn dùng dữ liệu của cùng trình duyệt. Lịch sử tạo trước bản 58 chỉ có vị trí audio, nên không đủ dữ liệu để cộng bù thời gian đã nghe.
- Lần nghe dở từ bản 58 giữ số giây đã tích lũy theo cách tính cũ. Phần audio phát sau cập nhật được cộng theo thời lượng nội dung. Lịch sử không có tốc độ của từng đoạn trước đây để quy đổi lại.
- Phép đo mới dùng vị trí audio, nên bỏ được việc lưu tốc độ trong mỗi mẫu và xử lý riêng sự kiện đổi tốc độ.

## Kiểm thử

- `npm run typecheck`, `npm run lint` và Sites build thành công. `npm test` đạt 420/420 ca.
- Playwright đạt 12/12 ca trên desktop và giao diện mobile. Ca mô phỏng ở 2× mở trang **Lịch sử nghe** sau khi phát 89 giây nội dung, xác nhận ở 119 giây chưa cộng lượt, đạt 120 giây cộng 1 lượt và mở lại sau đó vẫn chỉ có 1 lượt.
- Ca dùng MP3 thật kiểm tra nghe trọn chương ngắn qua lần mở lại trang, nghe lại từ đầu và tua qua đoạn chưa nghe. Các ca chạy trên dữ liệu QA cục bộ.
- Gitleaks 8.30.1 quét mã nguồn và lịch sử Git, không phát hiện khóa bị lộ.

## Phát hành

Thay đổi được chuẩn bị để phát hành qua kho nguồn nội bộ của Sites.

- Site công khai đã xuất bản phiên bản 58, commit `51cd3201f8246061c7eeb91af3031c20e4f99004`.
- Checkout đang dùng đã đồng bộ với commit trên kho nguồn Sites nội bộ. Chưa push lên GitHub.
- Site công khai đã xuất bản bản 59 với cách tính theo thời lượng nội dung, commit `ce15eba0dc79af7890ef7de8a36a235714734871`.
- Đã đồng bộ commit bản 59 vào checkout đang dùng. Các sơ đồ đã lưu và sơ đồ tốc độ 2× có trong báo cáo của bản phát hành.
