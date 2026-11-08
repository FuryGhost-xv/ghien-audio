# Thư Viện Sau Nửa Đêm

Đổi tên và thêm bìa cho truyện 150 chương trên Site công khai. Phần giới thiệu nay kể về thư viện cổ và cuốn sách lưu giữ ký ức.

`features/novels/server/chapter-demo.ts` chuyển tiêu đề từ `Truyện kiểm thử 150 chương` thành:

```ts
title: 'Thư Viện Sau Nửa Đêm',
coverUrl: '/covers/samples/thu-vien-sau-nua-dem.webp',
```

Trang chi tiết đọc `coverUrl` bằng component `Cover` có sẵn cho poster và nền. `features/novels/components/novel-detail.tsx` đổi ghi chú từ nội dung kiểm thử thành “Các chương hiện chưa có audio.” URL truyện tiếp tục dùng cùng UUID để người đã mở liên kết xem được bản mới.

Ảnh lưu tại `public/covers/samples/thu-vien-sau-nua-dem.webp`, WebP sRGB 1200 × 1600 px, 483.638 byte. Tạo bằng công cụ imagegen tích hợp, rồi chuẩn hóa bằng `node scripts/normalize-cover.mjs <ảnh nguồn> public/covers/samples/thu-vien-sau-nua-dem.webp`.

Prompt đã dùng:

> Use case: illustration-story. Asset: portrait 3:4 fantasy audiobook cover for the Vietnamese story Thư Viện Sau Nửa Đêm. A grand antique library open after midnight, high arched window with moonlight, shelves receding into blue shadow and an open book with a warm amber glow on a central wooden lectern. Refined painterly realism, midnight teal and warm brass, subtle floating dust, inviting and mysterious. Strong central focal point legible as a small book cover and suitable for center cropping. Full bleed artwork, no letters, typography, signatures, logos, watermark or border. Opaque.

Phạm vi gồm nội dung truyện, ảnh tĩnh và một dòng ghi chú. Rà soát đường hiển thị xác nhận chuỗi cũ được thay ở cả tiêu đề, mô tả và ghi chú. Phần dữ liệu chương vẫn dùng bộ sinh 150 chương với `audioUrl: null`.

Kiểm tra kiểu dữ liệu và build Sites đạt. Hai tệp kiểm thử `tests/integration/display-fixture.test.ts` và `tests/unit/chapter-groups.test.ts` đạt 5/5. `git diff --check` đạt.

Sites đã xuất bản phiên bản **13** từ commit nội bộ `47901b312f9003cda04b4fc6670a0692b5f11731`. Lượt triển khai `appgdep_6af02ee0612c8191b135c235380d7f6c` thành công.

Kiểm tra ẩn danh sau xuất bản: trang và ảnh đều trả HTTP 200, ảnh có kiểu `image/webp`. Trang hiện tên mới, không còn cụm “Truyện kiểm thử”, và API xác nhận 150 chương cùng 0 chương có audio. [Mở truyện](https://ghien-audio-moi.merindatyolariwin48b.chatgpt.site/novels/8f034d17-114d-48bd-a9fd-1bcaf0000150).

Biên nhận được bổ sung cục bộ sau triển khai. Trạng thái GitHub giữ theo lịch cập nhật đã đặt.
