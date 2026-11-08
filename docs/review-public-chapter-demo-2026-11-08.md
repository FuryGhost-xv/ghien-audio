# Truyện mẫu 150 chương trên Site công khai

Yêu cầu là mở truyện thử ngay trên Site Ghiền Audio đang công khai. Truyện dùng một URL riêng, hiển thị chương 1 đến 150 theo hai nhóm và cho phép thử ô tìm chương, thứ tự sắp xếp và chia sẻ URL.

## Thay đổi và cách hoạt động

`features/novels/server/chapter-demo.ts` tạo truyện cho đúng ID `8f034d17-114d-48bd-a9fd-1bcaf0000150`. Dữ liệu gồm 150 số chương liên tiếp, trạng thái `UPCOMING` và `audioUrl: null`.

```ts
const chapterCount = 150;
// Trong đối tượng chi tiết của truyện mẫu:
chapters: Array.from({ length: chapterCount }, (_, index) => {
  const number = index + 1;
  return {
    id: '8f034d17-114d-48bd-a9fd-' + String(number).padStart(12, '0'),
    novelId: demoId,
    number,
    title: 'Chương ' + number,
    status: 'UPCOMING',
    durationSeconds: 0,
    audioUrl: null,
    publishedAt: null,
  };
}),
```

`features/novels/server/read-model.ts` nhận diện ID sau khi kiểm tra UUID. Trang chi tiết và API cùng gọi hàm này, nên dùng chung bộ dữ liệu.

```ts
id.parse(novelId);
const demo = readChapterDemo(novelId);
if (demo) return demo;
```

`features/novels/types.ts` thêm trường tùy chọn `displayOnly`. `features/novels/components/novel-detail.tsx` dùng trường này để hiện ghi chú kiểm thử và ẩn thao tác theo dõi, lưu, thêm vào danh sách, báo lỗi và bình luận cho truyện mẫu. Giao diện chương sẵn có tự chia nhóm 100 và khóa nút phát khi `audioUrl` rỗng.

Truyện mẫu truy cập qua liên kết trực tiếp. Bộ dữ liệu được tạo từ code trong request đọc, nằm ngoài danh mục D1. Cách này dùng lại giao diện thật và tránh phải thêm luồng quản trị, quyền ghi hoặc migration chỉ để thử danh sách. Bản QA dùng SQL từ lượt trước vẫn có tệp riêng.

## Review và kiểm thử

- Tác nhân riêng rà soát module mẫu, hàm đọc, kiểu dữ liệu và thay đổi giao diện. Không có phát hiện cản trở xuất bản. Điểm giới hạn là truyện mẫu truy cập qua URL riêng và dùng luồng khởi tạo Site hiện có.
- `node ./node_modules/typescript/bin/tsc --noEmit` đạt. `node ./node_modules/vitest/vitest.mjs run` đạt **216/216** test trong **21/21** tệp.
- Build bằng helper Sites thành công. `git diff --check` đạt.
- QA cục bộ trả HTTP 200 cho trang mẫu, có tiêu đề và nhóm 101–150. API trả đúng chương 1 đến 150, 150 `audioUrl: null`, số audio bằng 0 và `displayOnly: true`. Một truyện thường vẫn trả dữ liệu từ D1.

## Triển khai

Sites đã xuất bản **phiên bản 12** từ kho nguồn nội bộ, commit `9cbc57d119417065872872e123fdc21bd393c5ea`.

- Phiên bản lưu: `appgprj_6ad9b1fa20a8819194dda408d0643cf7~appgver_9979f9d05b848191b65b80f0b02c0725`.
- Lượt triển khai: `appgdep_6af02d12238481918b89e2848795b469`, trạng thái **succeeded**.
- GET ẩn danh tại URL công khai trả HTTP **200**. Trang hiện nhóm 1–100 và 101–150. API trả 150 chương, 0 chương có audio.
- [Mở truyện kiểm thử trên Site công khai](https://ghien-audio-moi.merindatyolariwin48b.chatgpt.site/novels/8f034d17-114d-48bd-a9fd-1bcaf0000150).

Biên nhận này được bổ sung cục bộ sau triển khai. GitHub vẫn ở trạng thái trước lượt này.
