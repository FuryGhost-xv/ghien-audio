# Cập nhật Ghiền Audio v65 và cấu hình Cloudflare

Ngày 22/12/2026. Bản cập nhật kết hợp commit GitHub v64 `9f7aed9`, mã nguồn v65 `37efc148` và phần cấu hình khôi phục mật khẩu Gmail cho local và Cloudflare.

## 1. Đồng bộ lịch sử nghe

| Tệp | Công dụng |
| --- | --- |
| [0024_listening_progress.sql](../drizzle/0024_listening_progress.sql), [schema.ts](../db/schema.ts) | Tạo bảng tiến độ theo cặp tài khoản và chương, có chỉ mục theo thời gian. |
| [routes.ts](../features/listening/server/routes.ts), [progress.ts](../features/listening/server/progress.ts) | Đọc, lưu và xóa tiến độ theo phiên đăng nhập. Kiểm tra chương và file audio trước khi ghi. |
| [progress-sync.ts](../features/listening/client/progress-sync.ts), [player-context.tsx](../features/listening/components/player-context.tsx) | Giữ bản lưu ở trình duyệt, gửi mục chờ đồng bộ và khôi phục vị trí cùng mã lần nghe. |
| [history.tsx](../features/listening/components/history.tsx), [listening.tsx](../features/listening/components/listening.tsx) | Đọc lại vị trí khi bấm nghe tiếp. Chờ kết quả xóa từ server. |
| [account.tsx](../features/accounts/components/account.tsx), [shell.tsx](../components/shell.tsx) | Truyền ID tài khoản cho trình phát. Nhập lịch sử khách khi người dùng chọn. |
| [api.ts](../server/api.ts), [health.ts](../server/health.ts), [compact-data.ts](../db/compact-data.ts) | Nối API lịch sử, kiểm tra bảng mới và cập nhật thông tin lưu trữ. |

Trong `player-context.tsx`, v64 lưu tiến độ theo thiết bị:

```ts
localStorage.setItem(
  scopedDeviceKey(PROGRESS_KEY),
  JSON.stringify([entry, ...otherChapters].slice(0, PROGRESS_HISTORY_LIMIT)),
);
```

V65 vẫn ghi tại chỗ rồi gửi tiến độ tài khoản khi có mục cần lưu:

```ts
writeLocalProgress([entry, ...otherChapters]);
if (!upload && owner) return;
progressChanged.current = false;
if (started) pendingHistoryChapter.current = null;
if (owner && key === `${PROGRESS_KEY}:${owner}`) {
  void syncProgress(owner, entry, started).catch(() => setSyncNote('Lịch sử nghe sẽ đồng bộ lại khi có kết nối.'));
}
```

D1 giữ bản có thời điểm mới hơn theo cặp tài khoản và chương. Cùng lô ghi đó, server giữ tối đa 20 chương.

```sql
ON CONFLICT(user_id, chapter_id) DO UPDATE SET
  audio_key = excluded.audio_key, position_seconds = excluded.position_seconds,
  duration_seconds = excluded.duration_seconds, updated_at = excluded.updated_at,
  listening_run = excluded.listening_run
WHERE excluded.updated_at > listening_progress.updated_at
```

Khi nghe tiếp, thiết bị nhận cùng mã lần nghe. API lấy trạng thái đã cộng từ bảng lượt nghe rồi trả cùng tiến độ.

```ts
listeningRun: run && { ...run, sent: Boolean(row.counted) },
```

Chỉ mục `completion_playback` hiện có giữ một lượt cho mỗi mã. Hai thiết bị nghe tiếp không cộng dồn thời lượng với nhau. Khi cả hai gửi cùng mã, tổng lượt chỉ tăng một lần. Phát từ đầu bằng lần phát mới dùng mã riêng. Xóa lịch sử chỉ xóa tiến độ. [Sơ đồ và giải thích từng bước](review-listening-history-sync-2026-12-21.md)

## 2. Quên mật khẩu và triển khai

V64 đã có `mailConfiguration()` dùng binding Worker. Bản local thiếu biến Gmail nên API trả 503. Bản cập nhật cấp cùng bộ biến cho local và Worker. Luồng gửi Apps Script, kiểm tra link và thu hồi phiên cũ tiếp tục dùng code có sẵn. [mail-configuration.ts](../features/accounts/server/mail-configuration.ts)

```ts
if(settings.MAIL_PROVIDER==='apps-script'){
 const gatewayUrl=settings.MAIL_GATEWAY_URL?.trim(),gatewaySecret=settings.MAIL_GATEWAY_SECRET?.trim();
 return gatewayUrl&&gatewaySecret&&validGatewayUrl(gatewayUrl)&&/^[a-f0-9]{64}$/.test(gatewaySecret)?{provider:'apps-script',gatewayUrl,gatewaySecret,siteOrigin:url.origin}:null;
}
```

Hai lệnh mới trong [package.json](../package.json) chọn file Wrangler theo môi trường:

```json
"dev:cloudflare": "node ./node_modules/wrangler/bin/wrangler.js dev --config .wrangler/ghienaudio.local.json --ip 127.0.0.1 --inspector-port 0",
"deploy:cloudflare": "node ./node_modules/wrangler/bin/wrangler.js deploy --config wrangler.production.jsonc"
```

Local dùng `.wrangler/.dev.vars` cho URL và secret. Cloudflare lấy hai biến đó từ dashboard. [wrangler.production.jsonc](../wrangler.production.jsonc) định tuyến bản dựng ở `dist` và giữ các biến dashboard:

```json
"keep_vars": true,
"vars": {
  "MAIL_PROVIDER": "apps-script",
  "PUBLIC_SITE_URL": "https://ghienaudio.com"
}
```

[.env.example](../.env.example) liệt kê tên biến. [Hướng dẫn khôi phục mật khẩu và triển khai](GMAIL_PASSWORD_RECOVERY.md) có lệnh build/deploy, cách tạo file local và kiểm tra migration. Binding `DB` và `BUCKET` dùng lại `ghien-audio-db` và `ghien-audio-media`. Tên Worker lấy từ cấu hình local là `ghien-audio`. Đối chiếu tên và tài nguyên trong dashboard trước khi triển khai.

## 3. Kết quả review

- Khi ghép v65, [ARCHITECTURE.md](ARCHITECTURE.md) có xung đột vì nhánh GitHub đã có bảng frontend/backend chi tiết. Tôi giữ bảng của GitHub và cập nhật dòng về đồng bộ lịch sử. Hai tệp test đã chỉnh ở v64 giữ nguyên.
- Ca [listening-sync.spec.ts](../tests/e2e/listening-sync.spec.ts) đăng nhập qua API để tạo phiên. Lần đầu trình duyệt tải lại do fixture chưa ghi identity mà form đăng nhập đặt trên thiết bị. Tôi thêm cùng thiết lập identity vào hai ngữ cảnh test. Giữ các điều kiện kiểm tra vị trí, mã lần nghe, số lượt và xóa lịch sử.

```ts
const setDeviceIdentity = (id: string) => localStorage.setItem('ghien-audio:identity:v1', id);
await page.addInitScript(setDeviceIdentity, user.id);
```

- Một migration mới là đủ để đồng bộ lịch sử. Dùng lại phiên đăng nhập và chỉ mục chống trùng. Phần Gmail chỉ thêm cấu hình và hướng dẫn. Lockfile và cơ chế gửi mail giữ nguyên.

## 4. Kiểm thử

| Kiểm tra | Kết quả |
| --- | --- |
| `npm run install:ci` | Cài theo lockfile thành công. |
| `npm run typecheck`, `npm run lint`, `npm run build` | Đạt. |
| `node node_modules/vitest/vitest.mjs run --coverage --no-cache --configLoader runner` | 357/357 ca trong 31 tệp. Độ phủ dòng 96,63% trong phạm vi Vitest đo. |
| `node scripts/test-compact-database.mjs` | Đạt, giữ dữ liệu mẫu qua migration và kiểm tra đủ 16 bảng ứng dụng. |
| `node scripts/test-gmail-gateway.mjs`, `node scripts/test-mail-workerd.mjs` | Đạt với dịch vụ gửi mail giả lập. |
| Wrangler local và Miniflare với biến mẫu | Cả hai cấu hình nạp đúng biến mail. |
| `npm run deploy:cloudflare -- --dry-run` | Đạt. Wrangler đọc 87 tệp frontend và nhận binding DB/BUCKET. |
| `npm run test:e2e` và chạy lại ca đồng bộ | Lần quét cả bộ ghi nhận 81 đạt, 6 bỏ qua theo điều kiện thiết bị và 1 lỗi khởi tạo fixture desktop. Tiến trình báo cáo trên Windows được dừng sau khi đã in kết quả từng ca. Sau khi sửa fixture, chạy lặp ghi nhận 6/6 đạt. Lần chạy xác nhận bằng Playwright, reporter list, đạt 2/2 trên desktop và mobile với mã thoát 0. |
| `npm run security:secrets`, `git diff --cached --check` | Đạt. Gitleaks không tìm thấy secret. |

Bản cập nhật dành cho nhánh `codex/ghien-audio-current`. Kiểm thử đã dùng database và tài khoản mẫu, Gmail giả lập và Wrangler dry-run. Khi tự triển khai, đối chiếu migration 0024 trên D1, cấu hình URL và secret Gmail trên Worker rồi gửi một email thử. Lần cập nhật GitHub này không thực hiện thay đổi trực tiếp trên Sites hay Cloudflare.
