# Cấp quyền quản trị cho tài khoản đã đăng ký — 25/11/2026

## Yêu cầu và kết quả hiện tại

Chủ website yêu cầu cấp quyền quản trị cho một tài khoản đã đăng ký. Tài khoản quản trị hiện có phải giữ nguyên quyền. Báo cáo không lưu địa chỉ email thật hoặc dữ liệu tài khoản.

Đã thêm chức năng cấp ADMIN trong trang quản trị. Chức năng chỉ dành cho người đang đăng nhập với quyền ADMIN. Người quản trị nhập email trong tab **Tài khoản**; server kiểm tra tài khoản, cập nhật quyền và ghi lịch sử thao tác. Không tạo tài khoản mới, đổi mật khẩu hoặc chuyển quyền của quản trị viên hiện tại.

Tại thời điểm viết báo cáo: code và kiểm thử đã hoàn thành; chưa xuất bản chức năng này và chưa cấp quyền cho tài khoản thật. GitHub chưa cập nhật trong lượt này.

## Tệp thay đổi

| Tệp | Công dụng |
|---|---|
| `features/admin/server/admin.ts` | Thêm nhánh POST cấp ADMIN dưới xác thực và kiểm tra nguồn yêu cầu hiện có. |
| `features/admin/components/admin.tsx` | Thêm tab Tài khoản, form email và tên thao tác trong lịch sử. |
| `tests/integration/admin-users.test.ts` | Kiểm tra quyền truy cập, input, cập nhật và audit, gửi lặp, concurrency và rollback. |
| `docs/review-admin-grant-2026-11-25.md` | Lưu code, cách hoạt động, kết quả review và kiểm thử của thay đổi này. |

## Backend: trước và sau

Trước đây, `adminAction` chưa có nhánh cấp ADMIN cho tài khoản đã đăng ký. Cơ chế `bootstrapAdmin` chỉ dùng để khởi tạo quản trị viên đầu tiên. Điều kiện sau trong bootstrap được giữ nguyên:

```ts
db.prepare("UPDATE users SET role='ADMIN' WHERE id=? AND NOT EXISTS (SELECT 1 FROM users WHERE role='ADMIN')").bind(user.id)
```

Không sửa điều kiện khởi tạo để cấp thêm quản trị viên. Thay vào đó, nhánh mới nằm sau các kiểm tra dùng chung trong `adminAction`:

```ts
const user=await requireAdmin(db);
if(!['GET','POST'].includes(request.method))throw new AuthError('Phương thức không được hỗ trợ.',405);
if(request.method==='POST')requireSameOrigin(request);
if(path==='admin/users/grant-admin'&&request.method==='POST'){
 const input=z.object({email:z.string().trim().email().max(254).transform(value=>value.toLowerCase())}).strict().parse(raw);
 const target=await db.prepare('SELECT id,email,role FROM users WHERE email=?').bind(input.email).first<{id:string;email:string;role:string}>();
 if(!target)throw new AuthError('Email này chưa đăng ký tài khoản trên website.',404);
 if(target.role==='ADMIN')return {user:target,message:'Tài khoản đã có quyền quản trị.'};
 const saved=await db.batch([
  db.prepare("UPDATE users SET role='ADMIN' WHERE id=? AND role='LISTENER'").bind(target.id),
  db.prepare("INSERT INTO admin_audit(id,actor,action,target,details,created_at) SELECT ?,?,'admin.grant',?,?,? WHERE changes()=1").bind(crypto.randomUUID(),user.id,target.id,JSON.stringify({before:'LISTENER',after:'ADMIN'}),new Date().toISOString()),
  db.prepare('SELECT id,email,role FROM users WHERE id=?').bind(target.id),
 ]);
 const granted=saved[2].results[0] as {id:string;email:string;role:string}|undefined;
 if(!granted)throw new AuthError('Email này chưa đăng ký tài khoản trên website.',404);
 if(granted.role!=='ADMIN')throw new AuthError('Chưa thể cấp quyền quản trị cho tài khoản này.',409);
 return {user:granted,message:saved[0].meta.changes?'Đã cấp quyền quản trị.':'Tài khoản đã có quyền quản trị.'};
}
```

Đường dẫn công khai của API là `POST /api/admin/users/grant-admin`. Ví dụ input dùng địa chỉ giả:

```json
{ "email": "existing@example.invalid" }
```

`trim()` bỏ khoảng trắng hai đầu; `toLowerCase()` khớp cách lưu email khi đăng ký. `strict()` từ chối trường thừa như `actor` hoặc `role`. Người gọi không được tự chọn người thực hiện thao tác hoặc giá trị quyền cần ghi.

`requireAdmin` chạy trước việc tìm email đích. Khách chưa đăng nhập nhận 401, người dùng thường nhận 403. `requireSameOrigin` chặn request từ origin khác và `sec-fetch-site: cross-site`. Nhánh mới dùng lớp xử lý lỗi HTTP sẵn có; input không hợp lệ được chuẩn hóa thành lỗi 400.

## Transaction, gửi lặp và lịch sử

Ba câu SQL trong `db.batch()` thực hiện cùng transaction:

1. Chỉ chuyển tài khoản từ `LISTENER` sang `ADMIN`.
2. Chỉ ghi `admin.grant` khi câu UPDATE trước đó thật sự đổi một bản ghi, dựa trên `changes()=1`.
3. Đọc lại đúng ba trường `id`, `email`, `role` để trả về kết quả.

Audit dùng bảng `admin_audit` hiện có: `actor` là ID của ADMIN đang đăng nhập; `target` là ID tài khoản được cấp; `details` ghi chuyển đổi `LISTENER` → `ADMIN`. Không ghi mật khẩu, session, token hoặc email vào `details`.

Nếu tài khoản đã là ADMIN, server trả thông báo đã có quyền và không tạo audit mới. Nếu hai yêu cầu cùng cấp quyền một tài khoản, chỉ transaction đầu đổi quyền và ghi audit; yêu cầu sau đọc thấy ADMIN và vẫn trả kết quả hợp lệ. Nếu ghi audit lỗi, cả transaction rollback, quyền tài khoản không thay đổi. Nếu tài khoản đã bị xóa hoặc có trạng thái quyền không phù hợp trước bước ghi, server trả lỗi thay vì báo thành công.

Response chỉ có `user` gồm ba trường đã nêu và `message`. Không đọc `password_hash`, hồ sơ hoặc danh sách tài khoản để thực hiện chức năng này. Quyền mới có hiệu lực ở lần kiểm tra session tiếp theo vì server đọc vai trò hiện tại từ bảng `users`; không đổi cookie hay token đăng nhập.

## Frontend và luồng thao tác

Trước thay đổi, trang quản trị chưa có tab cấp quyền. Sau thay đổi, `features/admin/components/admin.tsx` thêm:

```tsx
<TabsTrigger value="accounts">Tài khoản</TabsTrigger>
```

Phần nội dung sử dụng `GrantAdminForm` và callback làm mới dashboard sẵn có:

```tsx
<TabsContent value="accounts"><section className="panel cloud-admin-panel"><h2>Cấp quyền quản trị</h2><p>Nhập email của tài khoản đã đăng ký trên website để cấp quyền ADMIN.</p><GrantAdminForm onGranted={reload}/></section></TabsContent>
```

Code gửi form:

```tsx
async function submit(event: FormEvent) {
 event.preventDefault();
 if (busy) return;
 setBusy(true); setMessage(''); setFailure('');
 try {
  const result = await api<{ message: string }>('/api/admin/users/grant-admin', { email });
  setMessage(result.message); onGranted();
 } catch (cause) { setFailure(errorMessage(cause)); }
 finally { setBusy(false); }
}
```

Ô email dùng `type="email"`, `required`, `maxLength={254}`; nút không gửi khi email trống. Trong khi gửi, fieldset bị vô hiệu hóa và nút hiện “Đang cấp quyền…”. Lỗi hiển thị bằng `Notice`; thành công hiển thị thông báo của server. Khi sửa email, thông báo cũ được xóa để tránh hiểu nhầm kết quả thuộc địa chỉ mới.

Luồng hoàn chỉnh: ADMIN mở `/admin` → chọn **Tài khoản** → nhập email → gửi form → helper `api` gọi POST → router admin chuyển tới `adminAction` → xác thực, kiểm tra nguồn và input → transaction D1 → trả thông báo → form hiển thị kết quả và reload dashboard. Tab **Lịch sử chỉnh sửa** nhận nhãn “Cấp quyền quản trị” cho action `admin.grant`.

## Lựa chọn đơn giản và phạm vi

Thêm một nhánh trong handler hiện có và một form nhỏ trong trang quản trị hiện có. Không thêm lớp service/repository, cơ chế phân quyền tổng quát, dependency, bảng hoặc migration. Không thêm biến môi trường, secret, API nhà cung cấp ngoài hoặc thao tác email cho việc cấp quyền này.

Không thay đổi bootstrap, token publisher, mật khẩu, phiên đăng nhập, schema, quyền quản trị viên hiện có hoặc dữ liệu truyện. Không thêm chức năng liệt kê tài khoản, thu hồi ADMIN hoặc xóa người dùng vì không nằm trong yêu cầu.

## Review

- Backend đã được agent chính review sau khi agent thực hiện sửa code và test. Agent viết báo cáo đọc diff frontend độc lập, đối chiếu helper API, cấu trúc Tabs và CSS hiện có.
- Không còn phát hiện cần sửa về xác thực, validation, audit, gửi lặp và rollback trong phần backend đã review. Form dùng đúng endpoint, xử lý busy/lỗi/thành công và làm mới lịch sử hiện có.
- Agent frontend cũng review backend độc lập: không có phát hiện cần sửa, bootstrap/publisher giữ nguyên. Nghi vấn thanh tab gây tràn ngang đã được kiểm tra bằng trình duyệt: 768px có page width 753px và tablist 620px; 601px có page width 586px; 390px có page width 375px. Các tab hiện tự xuống hàng đúng, không tràn trang. Không thêm CSS hoặc breakpoint khi không có lỗi thực tế.
- Không sửa định dạng các phần code cũ ngoài vị trí cần thiết. Không có số đo chứng minh chức năng này làm website nhanh hơn và không đưa ra tuyên bố hiệu năng.

## Kiểm thử và kết quả

Agent thực hiện backend đã chạy:

```text
npm test -- tests/integration/admin-users.test.ts tests/integration/admin.test.ts
2 files, 19 tests: PASS

npm run typecheck
PASS

git diff --check
PASS
```

Năm bài test mới dùng SQLite memory và dữ liệu `.invalid`:

1. Chuẩn hóa email, chỉ đổi role của tài khoản đích, giữ dữ liệu tài khoản và quyền ADMIN cũ; ghi đúng actor/target/details, gửi lại không thêm audit.
2. Email chưa đăng ký, email sai, email quá dài và trường thừa không tạo tài khoản hoặc thay quyền.
3. Chặn khách chưa đăng nhập, LISTENER, cross-origin, cross-site và request không phải POST.
4. Hai yêu cầu đồng thời đều nhận kết quả ADMIN nhưng chỉ có một audit.
5. Trigger kiểm thử làm audit insert thất bại; toàn bộ thay đổi role được rollback.

Agent chính báo đã chạy `npm run check` thành công sau khi ghép frontend/backend: typecheck, lint, 23 tệp với 232 test, secret scan và build đều đạt. Coverage toàn bộ ứng dụng: statements **90.62%**, branches **84.26%**, functions **94.39%**, lines **95.34%**. Đây là coverage của toàn bộ ứng dụng trong lần kiểm tra, không phải tỷ lệ riêng của chức năng cấp ADMIN.

## Triển khai và giới hạn

Trình duyệt local đã kiểm tra form bằng tài khoản QA riêng: email không tồn tại hiện lỗi đúng; gửi email QA đã là ADMIN hiện “Tài khoản đã có quyền quản trị.”; thông báo và nút hoạt động bình thường. Kiểm tra bố cục 768/601/390px không tràn ngang; đã trả viewport về mặc định. Không có tài khoản thật hoặc mật khẩu thật dùng trong QA.

Chưa phát hành hoặc thực hiện cấp quyền trên tài khoản thật tại thời điểm đóng gói báo cáo. Các test dùng SQLite local, không thay đổi database production và không thay thế xác minh thao tác bằng phiên ADMIN thật sau xuất bản.

Code và báo cáo đang ở checkout local. Chưa cập nhật GitHub; cập nhật source Sites nội bộ và phát hành là bước riêng, phải ghi kết quả thực tế sau khi công cụ xác nhận. Không đưa secrets, dữ liệu tài khoản thật, trạng thái QA, dependencies hoặc bản build vào source.
