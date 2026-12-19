# Ghiền Audio · Chọn giọng và báo lỗi trên thanh phát

Danh sách chương chỉ còn nút chọn hoặc phát chương. Sau khi người nghe chọn chương có audio, thanh phát phía dưới hiện tên giọng đang nghe và nút báo lỗi. Nút chọn giọng xuất hiện khi chương có ít nhất hai bản thu.

## Code đã sửa

Trước đây, hàm dựng từng thẻ trong `features/novels/components/novel-detail.tsx` hiện ô chọn giọng và nút báo lỗi. Đoạn này dùng chương của từng hàng để gọi trình phát hoặc mở form.

```tsx
<select aria-label={`Giọng đọc chương ${chapter.number}`}
  value={voice.audioUrl}
  onChange={event => player.play(novel, chapter, chapters, 0, event.target.value)}>
```

Giờ `features/listening/components/player.tsx` dùng chương hiện tại từ trình phát. Chọn một bản thu khác vẫn gọi cùng hàm phát với vị trí 0.

```tsx
const { novel, chapter, queue } = player.track;
const voices = chapter.voices ?? [];
```

```tsx
const selected = voice.audioUrl === chapter.audioUrl;
return <RadixPopover.Close asChild key={voice.audioUrl}>
  <button type="button" className={selected ? 'is-current' : ''} aria-pressed={selected}
    onClick={() => { if (!selected) player.play(novel, chapter, queue, 0, voice.audioUrl); }}>
    <span>{voice.name}</span>{selected && <Check size={16} aria-hidden="true" />}
  </button>
</RadixPopover.Close>;
```

Nút cờ lưu lại chương tại thời điểm bấm. Nếu audio tự chuyển chương trong lúc người dùng đang nhập phản ánh, form vẫn gửi cho chương đã chọn lúc mở.

```tsx
onClick={() => setReportChapter(chapter)}
```

```tsx
{reportChapter && <ChapterReportDialog chapter={reportChapter} onClose={() => setReportChapter(null)} />}
```

| Tệp | Vai trò |
| --- | --- |
| `features/novels/components/novel-detail.tsx` | Gỡ ô chọn giọng và nút báo lỗi khỏi từng chương. |
| `features/listening/components/player.tsx` | Hiện tên giọng, nút chọn giọng nếu có nhiều bản, và nút báo lỗi chỉ cho chương đang chọn. |
| `app/globals.css` | Xếp hai nút trong thanh phát ở cả desktop và mobile. Hai nút dùng cùng nhóm điều khiển. |
| `app/support/page.tsx` | Sửa hướng dẫn báo lỗi sang biểu tượng lá cờ trên thanh phát. |
| `features/chapter-reports/components/report-dialog.tsx` | Đóng hộp thoại khi khách bấm liên kết đăng nhập. Thanh phát dùng chung vẫn tồn tại khi chuyển trang. |
| `tests/e2e/chapter-reports.spec.ts` | Điều chỉnh bài kiểm tra hiện có để chọn chương trước khi mở form báo lỗi. |

## Luồng sử dụng

```mermaid
flowchart LR
    A["Bấm chương có audio"] --> B["Thanh phát lấy chương đang chọn"]
    B --> C["Hiện tên giọng đang nghe"]
    B --> D["Nút chọn giọng nếu có nhiều bản"]
    B --> E["Nút lá cờ của chương"]
    D --> F["Chọn giọng khác và phát bản đó từ đầu"]
    E --> G["Mở form báo lỗi cho chương lúc bấm"]
```

## Rà soát

Dùng lại trình phát, danh sách giọng, menu Radix và form báo lỗi sẵn có. Bấm lại giọng đang chọn chỉ đóng menu. Không thêm API, bảng, migration, biến môi trường, dependency hay dịch vụ. Chương chưa có audio không mở thanh phát, nên chưa có nút báo lỗi theo chương ở vị trí mới. Báo lỗi gửi theo chương như trước.

Lần kiểm tra đầu thấy form báo lỗi vẫn che trang tài khoản sau khi bấm Đăng nhập. Liên kết hiện gọi hàm đóng form trước khi chuyển trang.

```tsx
<Link className="button button-primary" href="/account" onClick={onClose}>Đăng nhập</Link>
```

Nguồn ban đầu là Sites v44 tại `bf5a9ae944144962cb4ebd84bf69bb729d548d14`. Thay đổi được chuẩn bị cho kho nguồn nội bộ Sites.

`npm run typecheck`, `npm run lint`, `git diff --check` và `build-site.mjs` đều đạt. Sau khi sửa lỗi đóng form, `npx playwright test tests/e2e/chapter-reports.spec.ts --project=desktop --project=mobile` đạt 2/2 trong QA cục bộ. Hai bài kiểm tra xác nhận nút chỉ xuất hiện sau khi chọn chương, luồng đăng nhập hoạt động và biểu mẫu vẫn gửi đúng chương.
