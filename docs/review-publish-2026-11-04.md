# Xuất bản website để kiểm tra trên máy khác

Ngày 04/11/2026. Yêu cầu: xuất bản Ghiền Audio để chủ sở hữu kiểm tra trên máy khác.

## Kết quả

- Đã xuất bản lại phiên bản **10**, trạng thái **succeeded**.
- URL: https://ghien-audio-moi.merindatyolariwin48b.chatgpt.site
- Project: `appgprj_6ad9b1fa20a8819194dda408d0643cf7`.
- Source commit: `ba65d3dce7f097cd9a89863d1a5849dc1ab2797c`.
- Version ID: `appgprj_6ad9b1fa20a8819194dda408d0643cf7~appgver_1c7c439c86608191ba956daedacf03ab`.
- Deployment ID: `appgdep_6aeb301d4c808191b6e448876702ffa6`.
- Environment revision: **28**.

## Mã nguồn và cách triển khai

Không sửa mã ứng dụng trong lượt này. Manifest đang dùng:

```json
{
  "d1": "DB",
  "r2": "BUCKET",
  "project_id": "appgprj_6ad9b1fa20a8819194dda408d0643cf7"
}
```

Luồng thực hiện: đọc manifest → kiểm tra Site và phiên bản mới nhất → đối chiếu source commit → triển khai trực tiếp saved version 10 có archive → xác nhận kết quả succeeded. Không cần tạo bản build hoặc phiên bản mới khi mã ứng dụng không đổi.

Quyền truy cập vẫn là `custom`, chỉ tài khoản chủ sở hữu. Trên máy khác cần đăng nhập cùng tài khoản ChatGPT đang được cấp quyền. Tài khoản đăng nhập của nền tảng Sites và tài khoản thành viên trong website là hai lớp riêng.

## Review và kiểm tra

- Review độc lập xác nhận HEAD đúng commit của phiên bản 10; thay đổi local trước lượt này chỉ là biên nhận triển khai trong báo cáo, không có thay đổi mã ứng dụng.
- Phiên bản 10 đã qua typecheck, lint, build, 215 kiểm thử unit/API/integration và 10 E2E desktop/mobile ở lượt tích hợp trước. Không chạy lại các kiểm tra đó trong lượt này vì mã không đổi.
- Native Sites trả kết quả triển khai succeeded cùng URL; không tuyên bố đã kiểm tra trên một máy vật lý khác.
- Không thêm dependency, migration, bảng dữ liệu hoặc cấu hình runtime. Không thay đổi audience hoặc gửi lời mời tài khoản.
- Không cập nhật GitHub. Biên nhận này lưu local sau triển khai, chưa nằm trong commit của phiên bản 10.

## Giới hạn

Site chưa có `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` và `GOOGLE_TTS_API_KEY`; tạo giọng thật vẫn cần cấu hình. Người truy cập không thuộc tài khoản được cấp quyền sẽ gặp yêu cầu đăng nhập hoặc từ chối truy cập của Sites.
