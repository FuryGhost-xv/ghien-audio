# Xuất bản đánh giá truyện trên Ghiền Audio

## Phạm vi

Đưa chức năng đánh giá từ bản local lên Site Ghiền Audio bắt đầu từ mã nguồn v62. Phạm vi gồm ô đánh giá ở trang chi tiết, API chấm sao và migration `0023_novel_ratings.sql`. Site tiếp tục dùng các binding `DB` và `BUCKET` hiện tại. Bảng điểm của Site bắt đầu trống. Các phiếu thử trên D1 của bản local thuộc môi trường khác.

## Mã thay đổi

| Tệp | Việc thực hiện |
| --- | --- |
| `features/novels/components/novel-detail.tsx` | Hiện ô đánh giá dưới phần thông tin truyện |
| `features/novels/components/novel-rating.tsx` | Đọc điểm, xử lý bấm sao, hiện điểm trung bình và số lượt |
| `app/globals.css` | Đồng bộ kiểu chữ phần thông tin, màu sao và xem trước khi rê chuột |
| `features/novels/types.ts` | Kiểu dữ liệu đánh giá dùng giữa server và giao diện |
| `features/novels/server/routes.ts` | Thêm API `GET` và `POST /api/novels/<id>/rating` |
| `drizzle/0023_novel_ratings.sql`, `db/schema.ts` | Tạo bảng đánh giá và ràng buộc |
| `tests/api/ratings.test.ts`, `scripts/test-compact-database.mjs` | Xác minh quyền gửi điểm, tính điểm, chống tạo lượt trùng và số bảng sau migration |

Ở v62, `NovelDetailView` chỉ hiển thị bộ thông tin truyện trong cột trái. Bản cập nhật thêm component dưới danh sách thông tin.

```tsx
          </dl>
          <NovelRating novelId={novelId} />
```

Khi rê chuột, CSS tô sao đang rê và các sao đứng trước. Khi chuột rời khỏi nút sao, màu hiển thị lại theo `fill` ứng với điểm cá nhân đã lưu.

```css
.story-rating-stars button:not(:disabled):is(:hover, :has(~ button:hover:not(:disabled))) svg {
  color: var(--rating-star-color);
  fill: currentColor;
}
```

Nút sao chỉ gửi đánh giá từ sự kiện bấm. API trả về điểm vừa lưu và các số tổng hợp để giao diện cập nhật.

```tsx
onClick={() => void rate(score)}
```

## Cách lưu và tính điểm

- Người xem truyện công khai thấy điểm trung bình và số lượt. API trả `myScore` cho đúng người đã đăng nhập.
- Khi bấm sao, API lấy mã tài khoản từ phiên đăng nhập. Điểm phải là số nguyên từ 1 đến 5 và truyện phải đang công khai.
- Khóa chính `(novel_id, user_id)` cho mỗi tài khoản một dòng trên một truyện. Khi đổi điểm hoặc gửi lại, D1 cập nhật dòng đó. Yêu cầu từ khách hoặc khác nguồn bị từ chối.
- Điểm trung bình là `AVG(score)`. Số lượt là số dòng điểm hợp lệ của truyện. Server ghi điểm và lấy kết quả trong cùng giao dịch bằng `db.batch()`. Cách này tận dụng ràng buộc của D1 và dữ liệu điểm hiện có, không cần lưu thêm bộ đếm tổng hợp.
- Ví dụ A chọn 5 sao và B chọn 3 sao thì giao diện hiện **4/5 · 2 lượt đánh giá**. Nếu A đổi xuống 3 sao, điểm thành **3/5 · 2 lượt đánh giá**.

```sql
INSERT INTO novel_ratings (novel_id, user_id, score)
SELECT id, ?, ? FROM novels WHERE id = ? AND status = 1 AND deleted_at IS NULL
ON CONFLICT(novel_id, user_id) DO UPDATE SET score = excluded.score
```

Migration chỉ có `CREATE TABLE novel_ratings` và `CREATE INDEX novel_ratings_user`. Hai khóa ngoại liên kết với `novels` và `users`. Migration không cần cập nhật dữ liệu của các bảng hiện có. Trước khi xuất bản, Site có 9 truyện, 155 chương và 4 tài khoản. Kiểm tra HTTP đọc được 10 đường dẫn ảnh và 6 đường dẫn audio trên Site.

## Kiểm thử trước khi xuất bản

Các bước kiểm thử và kết quả đối chiếu được ghi bên dưới.

- `npm run typecheck` và `git diff --check` đạt.
- `npm test` đạt 423 bài trong 31 tệp. Đã kiểm tra tài khoản khách, yêu cầu sai nguồn, điểm ngoài phạm vi, chấm lại và hai tài khoản chấm cùng truyện.
- `node scripts/test-compact-database.mjs` đạt trên dữ liệu mẫu. Bảng đánh giá là bảng ứng dụng thứ 15.
- Build qua công cụ Sites thành công. Hai lượt kiểm thử Chrome desktop và mobile dùng D1 mẫu đều đạt. Bài kiểm thử xác nhận rê chuột xem trước, rê ra khôi phục điểm và bấm mới gửi yêu cầu lưu.
- Diff cuối của bản phát hành gồm giao diện/API đánh giá, migration mới, kiểm thử và ghi chú này. Manifest tiếp tục dùng cùng ID Site, D1 và R2. Repo nội bộ Sites nhận commit dùng để phát hành.
