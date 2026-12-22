# Gửi email khôi phục bằng Gmail và Apps Script

Website gửi yêu cầu có chữ ký tới một Apps Script riêng. Script chỉ gửi email đặt lại mật khẩu; không đọc hộp thư Gmail. Nó chạy trên Google, không phụ thuộc máy tính đang bật.

## 1. Tạo script

1. Mở Apps Script bằng tài khoản Gmail sẽ gửi email và tạo dự án mới.
2. Chép `integrations/apps-script/Code.gs` vào tệp `Code.gs`.
3. Trong Project Settings, bật hiển thị `appsscript.json`. Chép nội dung `integrations/apps-script/appsscript.json` vào manifest.
4. Trong Script Properties, thêm:

| Tên | Giá trị |
|---|---|
| `GHIEN_SITE_ORIGIN` | `https://ghienaudio.com` |

Giá trị origin phải khớp website công khai và không có dấu `/` cuối. Script không tự dùng domain cũ. Nếu đổi domain sau này, cập nhật thuộc tính này cùng `PUBLIC_SITE_URL` của website.

5. Chạy `initializeGateway` một lần. Google yêu cầu chủ Gmail cấp quyền gửi email; bước này không gửi email thử.
6. Sau khi chạy thành công, Script Properties có thêm `GHIEN_MAIL_SECRET`. Đây là bí mật gồm 64 ký tự hex. Lưu giá trị vào `MAIL_GATEWAY_SECRET` của môi trường theo hướng dẫn bên dưới.

## 2. Triển khai Web app

Tạo deployment loại Web app, chạy dưới tài khoản chủ script (Execute as: Me), quyền truy cập Anyone. Website gọi gateway từ server nên gateway cần nhận được yêu cầu không kèm đăng nhập Google. Mọi yêu cầu gửi mail vẫn phải có chữ ký HMAC hợp lệ.

Sao chép URL kết thúc bằng `/exec`, dạng:

```text
https://script.google.com/macros/s/<deployment-id>/exec
```

Nếu tổ chức không cho phép Web app truy cập Anyone, cấu hình này chưa dùng được; không bỏ kiểm tra chữ ký hoặc nới quyền hộp thư để xử lý.

## 3. Chạy trên local bằng Wrangler

Mở checkout trong VS Code, chạy `npm run install:ci` và `npm run build`. Lệnh `npm run dev:cloudflare` dùng `.wrangler/ghienaudio.local.json` và đọc `.wrangler/.dev.vars`. Nếu đã có cấu hình D1/R2 local, giữ file đó. Với checkout mới, sao chép `wrangler.production.jsonc` vào `.wrangler/ghienaudio.local.json`, đổi tên Worker thành `ghien-audio-local` và chỉnh ba đường dẫn theo vị trí tệp.

| Khóa | Giá trị trong tệp local |
| --- | --- |
| `main` | `../dist/server/index.js` |
| `assets.directory` | `../dist/client` |
| `d1_databases[0].migrations_dir` | `../drizzle` |

Tạo `.wrangler/.dev.vars` cạnh cấu hình local, theo mẫu sau.

```dotenv
MAIL_PROVIDER=apps-script
MAIL_GATEWAY_URL=
MAIL_GATEWAY_SECRET=
PUBLIC_SITE_URL=
```

Đặt `MAIL_GATEWAY_URL` là URL `/exec`, `MAIL_GATEWAY_SECRET` là `GHIEN_MAIL_SECRET` và `PUBLIC_SITE_URL` là địa chỉ HTTPS sẽ mở link trong email. Địa chỉ này phải khớp `GHIEN_SITE_ORIGIN` của Apps Script. Nếu tệp JSON local có sẵn `vars.PUBLIC_SITE_URL`, đặt cùng giá trị hoặc bỏ khóa đó khỏi JSON để cấu hình origin ở một nơi. Khi thử gửi qua địa chỉ công khai từ bản local, chỉ dùng địa chỉ đó nếu cả hai cùng đọc D1 chứa token khôi phục. Với D1 riêng trên máy, dùng email giả lập hoặc một bản thử HTTPS trỏ tới cùng Worker/D1 thử.

Với D1 cục bộ mới và trống, chạy `npx wrangler d1 migrations apply DB --local --config .wrangler/ghienaudio.local.json` trước. Sau đó chạy `npm run dev:cloudflare` và mở địa chỉ Wrangler in ra. Thư mục `.wrangler` chứa cấu hình và dữ liệu riêng trên máy, đã được Git bỏ qua.

## 4. Triển khai Worker từ GitHub

Trong **Workers & Pages**, mở Worker Ghiền Audio, vào **Settings → Builds → Connect** và chọn repo `FuryGhost-xv/ghien-audio`. Đặt các giá trị sau. Tên Worker phải khớp `name` trong [wrangler.production.jsonc](../wrangler.production.jsonc).

| Mục | Giá trị |
| --- | --- |
| Production branch | `codex/ghien-audio-current` |
| Root directory | `/` |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy --config wrangler.production.jsonc` |

File Wrangler dùng D1 `ghien-audio-db` qua binding `DB` và R2 `ghien-audio-media` qua `BUCKET`. Đối chiếu database ID và bucket trong dashboard để dùng đúng tài nguyên chứa dữ liệu hiện tại. Cloudflare chạy lệnh deploy ứng dụng riêng với migration D1. Kiểm tra bảng của v65 bằng lệnh đọc sau.

```sh
npx wrangler d1 execute DB --remote --config wrangler.production.jsonc --command "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'listening_progress'"
```

Nếu bảng chưa có và D1 đã có schema đến 0023, sao lưu D1 rồi áp dụng tệp `drizzle/0024_listening_progress.sql` theo lịch sử migration của database đó. Với D1 nhập từ Sites, đối chiếu các bảng hiện có trước khi áp dụng để tránh chạy lại migration đã có hiệu lực. [Quản lý migration D1](https://developers.cloudflare.com/d1/reference/migrations/)

Trong **Settings → Variables and Secrets**, thêm `MAIL_GATEWAY_URL` với URL Web app và `MAIL_GATEWAY_SECRET` loại **Secret**. File Wrangler đã đặt `MAIL_PROVIDER=apps-script` và `PUBLIC_SITE_URL=https://ghienaudio.com`. Đặt cùng origin trong Script Properties. Nếu giữ email khôi phục cho cả tên miền Sites cũ và tên miền mới, dùng hai dự án Apps Script với origin tương ứng.

Gắn `ghienaudio.com` tại **Settings → Domains & Routes → Add → Custom Domain** trên Worker Ghiền Audio. Kiểm tra truyện, ảnh, phát audio và đăng nhập bằng tài khoản thử. [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) · [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/) · [Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)

## 5. Kiểm tra email khôi phục

```sh
node scripts/test-gmail-gateway.mjs
npm test -- tests/unit/mail-config.test.ts tests/integration/password-reset.test.ts
```

Mở URL `/exec` để kiểm tra trạng thái gateway. Phản hồi `{ "ready": true }` xác nhận script có origin và secret hợp lệ. Để kiểm tra giao thư, dùng tài khoản thử tại `/forgot-password`, kiểm tra Inbox và Spam, rồi mở link từ email. Link chỉ dùng một lần và hết hạn sau 30 phút. Đặt lại mật khẩu thu hồi các phiên đăng nhập cũ của tài khoản.

## Giới hạn và lỗi cấu hình

- Script giới hạn 20 email mỗi giờ, 80 email mỗi 24 giờ và giữ tối thiểu 10 lượt quota MailApp chưa sử dụng. Hạn mức Google thực tế của tài khoản vẫn áp dụng.
- Website trả 503 nếu thiếu cấu hình mail và 429 nếu vượt giới hạn yêu cầu. Kiểm tra Web app đã deploy, quyền **Anyone**, origin, secret và quota Gmail nếu chưa nhận được email.
- Gmail có thể đã nhận yêu cầu trước khi Worker hết thời gian chờ. Khi cần gửi lại, dùng luồng yêu cầu link mới sau khoảng chờ. Tránh đưa secret hoặc link khôi phục vào log.

Hướng dẫn Google [Web apps](https://developers.google.com/apps-script/guides/web), [Script Properties](https://developers.google.com/apps-script/guides/properties), [MailApp](https://developers.google.com/apps-script/reference/mail/mail-app).
