# Mở truy cập công khai Ghiền Audio

Ngày 04/11/2026. Chủ sở hữu yêu cầu mọi người truy cập website mà không cần tài khoản ChatGPT.

## Kết quả và cấu hình

Site `appgprj_6ad9b1fa20a8819194dda408d0643cf7` đã chuyển từ `custom` sang `public`, access policy revision **2**. Dịch vụ xác nhận cập nhật lúc `2026-11-04T13:19:35.744078+00:00`.

URL: https://ghien-audio-moi.merindatyolariwin48b.chatgpt.site

Thay đổi cấu hình thực tế:

```json
{"access_mode":"custom"}
```

chuyển thành:

```json
{"access_mode":"public"}
```

Luồng thực hiện: kiểm tra manifest và Site → gọi Sites update_site_access với đúng project và access_mode public → nhận xác nhận → gửi GET không cookie, token hoặc phiên đăng nhập để kiểm tra truy cập thật.

Không sửa mã ứng dụng. Cấu hình truy cập do Sites quản lý; không thêm endpoint, bảng, migration, dependency hoặc secret. Phiên bản đang chạy vẫn là **10**, commit `ba65d3dce7f097cd9a89863d1a5849dc1ab2797c`. Không cần build hoặc triển khai lại chỉ để đổi audience.

## Kiểm tra và review

Yêu cầu HTTP không có cookie/token, không tự đi theo chuyển hướng:

| Đường dẫn | HTTP | Chuyển hướng |
|---|---|---|
| `/` | 200 | Không |
| `/search?browse=genres` | 200 | Không |
| `/api/catalog` | 200 | Không |
| `/api/admin/production` | 401 | Không |

Trang chủ và tìm kiếm không trả trang đăng nhập ChatGPT. API quản trị vẫn yêu cầu phiên đăng nhập của website.

Review độc lập đối chiếu code: trang chủ/catalog cho phép khách; tài khoản dùng cookie `ghien_session` và D1; `requireAdmin` vẫn từ chối người chưa đăng nhập hoặc không đúng vai trò. Không thay đổi các kiểm tra này.

Không có phát hiện cần sửa trong phạm vi đổi audience. Không chạy lại bộ unit/E2E vì mã nguồn không đổi. Kiểm tra HTTP là bằng chứng truy cập ẩn danh, không phải kiểm tra bằng một máy vật lý khác.

## Trạng thái lưu trữ

Chỉ thay đổi quyền xem website. Báo cáo này lưu local sau cập nhật; không push GitHub hoặc tạo phiên bản source mới. Tài khoản quản trị và các thao tác theo dõi/bình luận vẫn theo cơ chế tài khoản riêng của website.
