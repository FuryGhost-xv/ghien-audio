# Sửa chậm mở đăng nhập — 06/11/2026

## 1. Yêu cầu và phạm vi

Sửa việc bấm Đăng nhập nhưng trang giữ trạng thái “Đang tải…”, ưu tiên cấu trúc đơn giản.

Chỉ sửa cơ chế ghi nhớ database đã khởi tạo và test hồi quy. Giữ nguyên trang tài khoản, session, quyền quản trị, URL, cookie và dữ liệu hiện có. Không thêm Context session, timeout cho toàn bộ API hoặc lớp xử lý mới khi chưa cần.

Kết quả cuối: bản sửa đã qua kiểm thử local và lưu thành Site version 11. **Chưa triển khai thành công lên website công khai**, do dịch vụ hosting trả `no healthy upstream` ở cả hai lần triển khai. Không lấy phản hồi của Worker cũ làm bằng chứng hiệu năng của bản sửa.

Website: https://ghien-audio-moi.merindatyolariwin48b.chatgpt.site

Project: `appgprj_6ad9b1fa20a8819194dda408d0643cf7`.

Base source: `ba65d3dce7f097cd9a89863d1a5849dc1ab2797c`, Site version 10. Đã mở và đối chiếu nguồn mới nhất bằng source helper của Sites trước khi sửa.

## 2. Vấn đề đã tìm thấy

Số đo trước sửa trên bản đang chạy:

| Yêu cầu | Kết quả 3 lần đo |
|---|---|
| HTML `/account` | 0,475 / 0,191 / 0,290 giây, đều HTTP 200 |
| `/api/auth/session` | Cả 3 lần không trả byte nào trước giới hạn đo 30 giây |
| `/` | Cả 3 lần không trả byte nào trước giới hạn đo 30 giây |

`server/api.ts:30` và `app/page.tsx:8` đều đợi `ensureCompactData(db)`. Hàm cũ lưu Promise đang chạy trong WeakMap ở phạm vi module. Nếu Promise không kết thúc, request sau dùng cùng đối tượng binding DB trong cùng Worker isolate sẽ tiếp tục đợi nó. `AccountView` chờ kết quả session nên chưa hiện biểu mẫu.

Log có session bị hủy sau khoảng 77 giây và 534 giây nhưng chỉ dùng 1–2 ms CPU. Trạng thái `canceled` chưa chứng minh việc hủy gây ra lần kẹt đầu tiên. Database có marker `compact_database_v1`, nên không phải mỗi lần mở trang đều sao chép lại dữ liệu cũ.

## 3. Tệp và code đã sửa

### `db/compact-data.ts`, dòng 2–11

Trước:

```ts
const readiness = new WeakMap<D1Database, Promise<void>>();

export function ensureCompactData(db: D1Database): Promise<void> {
 const ready = readiness.get(db); if (ready) return ready;
 const initialization = initializeCompactData(db).catch(error => { readiness.delete(db); throw error; });
 readiness.set(db, initialization); return initialization;
}
```

Sau:

```ts
const readiness = new WeakSet<D1Database>();

export async function ensureCompactData(db: D1Database): Promise<void> {
 if (readiness.has(db)) return;
 await initializeCompactData(db);
 readiness.add(db);
}
```

Ý nghĩa:

1. Đã khởi tạo thành công thì thoát ngay, không đọc marker lặp lại.
2. Chưa thành công thì request tự thực hiện kiểm tra, không nhận lại Promise đang chờ của request khác.
3. Chỉ thêm DB vào WeakSet sau khi `await` thành công. Nếu thất bại, lần sau vẫn được thử lại; không cần `catch/delete` để sửa cache.

Luồng sau sửa: bấm Đăng nhập → tải `/account` → GET `/api/auth/session` → kiểm tra readiness riêng nếu chưa thành công → đọc phiên → trả user hoặc null → hiện hồ sơ hoặc biểu mẫu.

Đánh đổi: các request đầu đến đồng thời có thể cùng đọc marker trước khi một request hoàn tất. Bản đang chạy đã có marker, nên đây là truy vấn kiểm tra nhỏ. Giữ nguyên gate để không thay đổi giả định tương thích dữ liệu của các route khác.

### `tests/integration/public-content.test.ts`, dòng 35–72

Test cũ được đổi tên cho đúng hành vi mới. Sau một lần lỗi và hai lần thành công đồng thời, số truy vấn dự kiến đổi từ 2 thành 3. Lời gọi sau khi thành công không tạo truy vấn mới.

Test hồi quy mới giữ truy vấn đầu ở trạng thái chờ và kiểm tra request sau bắt đầu truy vấn riêng:

```ts
const first = ensureCompactData(db);
const second = ensureCompactData(db);
const queriesWhileFirstPending = calls;
releaseFirst(marker);
await Promise.all([first, second]);
expect(queriesWhileFirstPending).toBe(2);
await ensureCompactData(db);
expect(calls).toBe(2);
```

Binding D1 trong test là giả lập. Test chủ động giải phóng Promise đầu để kết thúc sạch, không dùng dữ liệu thật hoặc chờ timeout. Trước sửa, test mới nhận 1 truy vấn thay vì 2 và thất bại; sau sửa đạt.

### Báo cáo này

`docs/review-login-readiness-2026-11-06.md` ghi lại code, quyết định giữ phạm vi nhỏ, kiểm thử và biên nhận triển khai.

Các ghi chú triển khai ngày 03–04/11 đã có thay đổi local từ trước lượt này được giữ nguyên; chúng không phải thay đổi hành vi ứng dụng của bản sửa đăng nhập.

## 4. Vì sao chọn cách này

Chỉ đổi loại cache từ “tác vụ đang chạy” sang “đã hoàn thành”. Không thêm dependency, bảng, migration, secret, biến môi trường, dịch vụ hay API mới. Không đưa thông tin phiên riêng tư vào cache công khai.

Không sửa trùng lặp session giữa Shell và AccountView trong lượt này: sửa cơ chế chờ chung trước rồi đo lại giúp tránh mở rộng cấu trúc khi chưa cần. Không thêm timeout chung vì các API dịch/tạo giọng hoặc tải lên có thời gian xử lý khác nhau.

## 5. Kiểm thử đã chạy

Các lệnh dưới đây dùng Node đi kèm Codex. Khi chạy Vitest, TEMP/TMP của riêng tiến trình được trỏ vào `.sites-runtime/test-tmp`, không sửa cấu hình hệ thống.

| Lệnh/kiểm tra | Kết quả |
|---|---|
| `node node_modules/vitest/vitest.mjs run tests/integration/public-content.test.ts` trước sửa hàm | 2 test thất bại, 3 đạt; xác nhận regression bắt được code cũ |
| `node node_modules/vitest/vitest.mjs run tests/integration/public-content.test.ts tests/integration/accounts-collections.test.ts tests/api/routes.test.ts` sau sửa | 37/37 test đạt, 3/3 tệp đạt |
| `node node_modules/typescript/bin/tsc --noEmit` | Exit 0 |
| `node node_modules/vitest/vitest.mjs run` | 216/216 test đạt, 21/21 tệp đạt |
| `node <Sites-plugin>/scripts/build-site.mjs` | Exit 0, Vinext build hoàn tất |
| `git diff --check` | Exit 0 |
| `node scripts/prepare-e2e.mjs` | Exit 0; schema và fixture chỉ trong `.qa/state` |
| Wrangler bản build, `--local --persist-to .qa/state --port 3011` + kiểm tra trình duyệt | Hiện biểu mẫu; đăng nhập tài khoản QA thành công, hiện hồ sơ; đăng xuất thành công; từ trang chủ bấm Đăng nhập hiện lại biểu mẫu |
| GET session trên QA, không cookie | HTTP 200, 0,002849 giây trong một mẫu; không dùng số này làm số đo production |

Lần thử Vitest ban đầu không chạy được test do lỗi EPERM tại cache trong thư mục tạm sandbox. Đã chuyển thư mục tạm của tiến trình sang workspace rồi chạy lại thành công như bảng trên. Đây là lỗi môi trường kiểm thử, không phải lỗi ứng dụng.

Không chạy lint vì không đổi ranh giới import hay cấu trúc module. Không chạy lại toàn bộ Playwright E2E; lượt này kiểm tra tương tác qua trình duyệt với QA cục bộ và chạy toàn bộ unit/integration/API. Không dùng tài khoản thật để gửi đăng nhập trên production.

## 6. Review cuối

Đã có tác nhân riêng đọc diff cuối: không có phát hiện cần sửa. Kiểm tra xác nhận không giữ Promise D1 đang chờ giữa request, lỗi không đánh dấu DB đã sẵn sàng, thành công được ghi nhớ. Không có thay đổi hành vi ngoài phạm vi readiness.

Test deferred xác nhận hai truy vấn độc lập khi lần đầu chưa kết thúc, rồi giải phóng lần đầu trước khi đợi cả hai; không phải bài đo thời gian hoàn thành request thứ hai. Kết quả HTTP sau triển khai là kiểm chứng riêng cho bản thật.

## 7. Triển khai và Git

Đã kiểm thử và build local. Nguồn đã lưu vào kho **nội bộ Sites**, đóng gói và lưu thành phiên bản mới, giữ audience public:

- Source commit: `86b645cf0e813254a9287b44348b0d8927999503`.
- Site version: **11**.
- Version ID: `appgprj_6ad9b1fa20a8819194dda408d0643cf7~appgver_40d7c40cafa08191a61151d7e9bb8ce5`.
- Lần triển khai 1: `appgdep_6aed9d60478081918e8bb9a96be248e3`, **failed**, `no healthy upstream`.
- Lần triển khai 2: `appgdep_6aed9da5e9288191a223c39ad3a293ce`, **failed**, cùng thông báo.
- Environment revision vẫn **28**; không sửa môi trường hay quyền truy cập để thử vượt lỗi hosting.

Sau lần lỗi đầu, một GET session trả HTTP 200 trong 3,098869 giây. Tuy nhiên, log Worker cho thấy cùng scriptVersion `c054ed53-14f1-43a5-a8ed-48d5f54ae8bc` cả trước và sau thử triển khai, đồng thời có các request thành công trước khi bản sửa được phát hành. Vì vậy **không quy sự phục hồi này cho bản sửa**, không dùng nó để tuyên bố giảm độ trễ production.

Chưa có phép đo trước/sau hợp lệ cho version 11 trên production. Có thể tiếp tục triển khai chính saved version 11 khi dịch vụ hosting hoạt động lại; không cần tạo lại Site, đổi audience hoặc build lại code không thay đổi.

Phần biên nhận này được bổ sung local sau publication attempt; bản báo cáo trong source commit đã có code, review và kiểm thử trước triển khai.

Không push kho GitHub `FuryGhost-xv/ghien-audio` trong lượt này; lịch cập nhật tuần giữ nguyên. Không đưa `.qa`, runtime tạm, node_modules hoặc bản build vào kho mã nguồn.

## 8. Giới hạn

Bản sửa ngăn một Promise kẹt được truyền tiếp qua cache readiness. Nó không tự đặt timeout cho một truy vấn D1 riêng lẻ. Việc xác định chính xác tác nhân gây kẹt ban đầu trên version 10 vẫn thiếu log từng await; chưa coi trạng thái `canceled` là bằng chứng nguyên nhân.

Số đo production phụ thuộc đường truyền và vị trí máy; không cam kết mọi chức năng luôn dưới một giây trên mọi mạng.
