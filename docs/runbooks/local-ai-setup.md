# Cài AI và giọng đọc local trên Windows

Hướng dẫn cho người chưa cài model, cập nhật 2026-09-30. Bộ khởi đầu: **Ollama + Qwen2.5 7B** để dịch, **VieNeu-TTS v3 Turbo CPU** để đọc tiếng Việt, PostgreSQL local và worker của Ghiền Audio. Chưa chạy model thật trên máy này; các bước dưới đây là cấu hình được đối chiếu với tài liệu và API upstream, cần nghiệm thu bằng đoạn ngắn trước khi sản xuất chương dài.

## 1. Chuẩn bị project

Cần Git và Node.js 22 trở lên. Dùng PowerShell, mở mỗi tiến trình dài ở một terminal riêng. Lấy nhánh triển khai từ repository riêng tư bằng tài khoản GitHub được cấp quyền:

```powershell
git clone --branch codex/mvp-vertical-slice https://github.com/FuryGhost-xv/ghien-audio.git
Set-Location ghien-audio
npm ci
if (!(Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
```

Mọi lệnh `npm` bên dưới chạy tại thư mục có `package.json` này. Không dùng thư mục `legacy/vite-starter`. Sửa `.env` bằng trình soạn thảo:

```dotenv
APP_URL=http://127.0.0.1:3000
PUBLIC_APP_URL=http://127.0.0.1:3000
API_URL=http://127.0.0.1:3000
LOCAL_DB_PASSWORD=THAY_BANG_MAT_KHAU_RIENG
DATABASE_URL=postgresql://ghien_audio:THAY_BANG_MAT_KHAU_RIENG@127.0.0.1:5433/ghien_audio
SESSION_SECRET=THAY_BANG_CHUOI_NGAU_NHIEN
ADMIN_EMAIL=dia-chi-email-cua-ban@example.com
ADMIN_PASSWORD=THAY_BANG_MAT_KHAU_ADMIN_IT_NHAT_12_KY_TU
PAID_AI_ENABLED=false
PAID_TTS_ENABLED=false
LLM_PROVIDER=local
TTS_PROVIDER=local
LOCAL_LLM_URL=http://127.0.0.1:11434
LOCAL_LLM_MODEL=ghien-qwen
LOCAL_TTS_URL=http://127.0.0.1:8000
LOCAL_TTS_MODEL=vieneu-v3-turbo
STORAGE_PROVIDER=local
```

Giữ các biến còn lại từ `.env.example`. Mật khẩu DB ở hai dòng phải giống nhau; dùng chữ/số cho lần cài đầu để tránh phải URL-encode. Tạo `SESSION_SECRET` rồi dán kết quả vào `.env`:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

`.env`, database, audio và model không đưa lên GitHub. Không dùng `TEST_DATABASE_URL` trỏ vào database có dữ liệu thật: bài E2E sẽ tạo dữ liệu kiểm thử.

## 2. Cài Ollama và model dịch

Tải và chạy [bộ cài Ollama cho Windows](https://ollama.com/download/windows), rồi mở PowerShell mới. Tải model:

```powershell
ollama pull qwen2.5:7b
ollama list
```

Model này hiện khoảng **4,7 GB tải về**, hỗ trợ tiếng Việt, Anh và Trung; dung lượng tải không phải mức RAM cần khi chạy. Chọn đoạn 100–300 từ để thử trước. Tốc độ và bộ nhớ thực tế phụ thuộc cấu hình máy. [Thông tin model chính thức](https://ollama.com/library/qwen2.5:7b).

Tạo model cấu hình context 8.192 token để có chỗ cho nguồn, glossary và bản dịch. Chạy tại root Ghiền Audio:

```powershell
New-Item -ItemType Directory -Path .local -Force | Out-Null
@'
FROM qwen2.5:7b
PARAMETER num_ctx 8192
'@ | Set-Content -LiteralPath .local/Modelfile.ghien -Encoding ascii
ollama create ghien-qwen -f .local/Modelfile.ghien
Invoke-RestMethod http://127.0.0.1:11434/v1/models
```

Đây là cách Ollama cấu hình context cho API tương thích OpenAI; worker gọi `/v1/chat/completions`. [Tài liệu Ollama](https://docs.ollama.com/api/openai-compatibility).

Nếu không kết nối được cổng 11434, mở ứng dụng Ollama; nếu chưa có tiến trình server, chạy `ollama serve` trong terminal riêng. Nếu báo cổng đã dùng thì server đã chạy. Chỉ chọn model đã tải local; không chọn model có hậu tố `cloud`.

## 3. Cài VieNeu-TTS để đọc tiếng Việt

Cài công cụ quản lý Python `uv`, theo [hướng dẫn của Astral](https://docs.astral.sh/uv/getting-started/installation/):

```powershell
winget install --id=astral-sh.uv -e
```

Mở PowerShell mới ở thư mục dành cho phần mềm local, ngoài repository Ghiền Audio. Ví dụ tạo thư mục `AI` trong thư mục cá nhân, rồi chạy:

```powershell
git clone https://github.com/pnnbao97/VieNeu-TTS.git
Set-Location VieNeu-TTS
git checkout 85344322b7258b4e25479b692e8e3396baf9db34
uv sync --locked
$env:HOST='127.0.0.1'
$env:PORT='8000'
$env:VIENEU_BACKEND='onnx'
$env:VIENEU_PRECISION='fp32'
uv run python -m apps.openai_speech
```

Giữ terminal này mở. Lần đầu có thể tải Python, dependencies và weights. Bản CPU dùng ONNX, không yêu cầu cài CUDA; giữ `fp32` cho lần thử đầu. Nếu muốn dùng GPU NVIDIA, xem nhánh cài CUDA trong [README VieNeu-TTS](https://github.com/pnnbao97/VieNeu-TTS). Mã commit trên là bản API đã đối chiếu; weights được upstream tải riêng, cần ghi lại revision model khi nghiệm thu.

Chọn **v3 Turbo chạy local**. VieNeu v4 hiện là dịch vụ riêng của tác giả. Model card v3 Turbo ghi Apache-2.0 và cho phép audio từ preset voices dùng trong sản phẩm thương mại; lưu notices khi phân phối model. Quyền đối với truyện nguồn vẫn phải được xác nhận riêng. [Model card và phần quyền sử dụng](https://huggingface.co/pnnbao-ump/VieNeu-TTS-v3-Turbo).

API đã đối chiếu trả WAV qua `/v1/audio/speech`, danh sách giọng ở `.data` của `/v1/voices`. Nó **bỏ qua tốc độ tạo giọng**: chọn tốc độ **1× trong Studio**; tốc độ phát của player vẫn hoạt động. Worker báo lỗi nếu upstream báo bỏ qua một tốc độ tạo khác 1×. [Mã nguồn API của phiên bản đã chọn](https://github.com/pnnbao97/VieNeu-TTS/blob/85344322b7258b4e25479b692e8e3396baf9db34/apps/openai_speech.py).

## 4. Khởi động database và tạo admin

Terminal Ghiền Audio thứ nhất:

```powershell
npm run db:local
```

Đợi thông báo PostgreSQL đang nghe `127.0.0.1:5433`. Giữ terminal mở. Terminal Ghiền Audio thứ hai:

```powershell
npm run db:migrate
npm run admin:create
```

Admin dùng email/password trong `.env`. Sau khi tạo thành công có thể xóa giá trị `ADMIN_PASSWORD` khỏi `.env`; tài khoản đã lưu hash trong DB. Không đổi `LOCAL_DB_PASSWORD` sau khi khởi tạo cluster mà không đổi password bên trong PostgreSQL.

Lấy giọng từ server TTS và đăng ký **một lần** vào Ghiền Audio:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/health
$voiceList = (Invoke-RestMethod http://127.0.0.1:8000/v1/voices).data
$voiceList | Select-Object id,name
$chosenVoice = Read-Host 'Nhap chinh xac id giong o danh sach tren'
if ($chosenVoice -notin $voiceList.id) { throw 'Voice id khong co trong runtime' }
npm run voice:add -- "$chosenVoice" "$chosenVoice"
```

Không lấy ID UUID của database để thay cho voice ID của runtime. Trong Studio, chọn giọng vừa đăng ký từ danh sách. Không cần đặt `LOCAL_TTS_VOICE` khi đã chọn giọng rõ ràng.

## 5. FFmpeg, web và worker

Repository có binary FFmpeg/ffprobe dành cho development trong devDependencies. Ở terminal worker, dùng đường dẫn từ package để khỏi phải cấu hình PATH Windows:

```powershell
$env:FFMPEG_PATH = node -p "require('@ffmpeg-installer/ffmpeg').path"
$env:FFPROBE_PATH = node -p "require('@ffprobe-installer/ffprobe').path"
& $env:FFMPEG_PATH -version
& $env:FFPROBE_PATH -version
npm run worker
```

Hai biến trên chỉ có hiệu lực trong terminal này. Khi mở lại terminal, chạy lại chúng; hoặc lưu đường dẫn dùng dấu `/` vào `.env`. Khi cài production bằng `--omit=dev`, cần tự cài FFmpeg/ffprobe và đặt đường dẫn tương ứng.

Ở terminal Ghiền Audio khác:

```powershell
npm run dev
```

Mở [Ghiền Audio local](http://127.0.0.1:3000) và đăng nhập ở `/admin/login`. Dùng đúng `127.0.0.1`, khớp `APP_URL`, để thao tác admin qua kiểm tra Origin.

## 6. Lần chạy thật đầu tiên

1. Tạo truyện thử do bạn sở hữu; chọn nguồn English hoặc Chinese, khai báo quyền sử dụng.
2. Nhập một chương ngắn 100–300 từ. Bấm dịch và quan sát job hoàn tất.
3. Soát tên riêng, ý nghĩa, câu thiếu; sửa tiếng Việt rồi lưu và duyệt text.
4. Chọn giọng đã đăng ký, tốc độ tạo 1×, tạo preview một câu. Nghe xác nhận có tiếng Việt rõ ràng.
5. Tạo audio toàn chương. Kiểm tra từng đoạn và bản ghép, rồi duyệt audio và publish.
6. Mở trang truyện, phát chương, đổi route, tải lại và xác nhận khôi phục vị trí nghe.
7. Ghi model/revision, voice ID, thời gian dịch/TTS, tổng duration, lỗi phát âm và kết quả nghe vào [biên bản nghiệm thu](verification.md).

Chỉ đánh dấu T30 hoàn tất sau lượt thử model thật này. Các bài kiểm thử tự động hiện dùng bản dịch cố định và tín hiệu âm thanh để kiểm tra pipeline; chúng không đánh giá chất lượng dịch hay giọng đọc.

## 7. Xử lý lỗi thường gặp

| Triệu chứng | Cách xử lý |
|---|---|
| Job ở QUEUED | Kiểm tra terminal worker còn chạy và dùng cùng `DATABASE_URL` với web. |
| Lỗi kết nối 11434 / 8000 | Kiểm tra server tương ứng, `/v1/models` hoặc `/health`; chờ tải model xong. |
| HTTP 400 unknown voice | Lấy lại `/v1/voices`; đăng ký đúng ID và chọn lại voice. |
| TTS không hỗ trợ speed | Dùng tốc độ tạo 1×; thay tốc độ nghe ở player. |
| JSON entity extraction lỗi / output truncated | Thử nguồn ngắn hơn; kiểm tra model/context. Không duyệt bản dịch thiếu. |
| Thiếu RAM hoặc request quá 10 phút | Đóng ứng dụng nặng, thử chương ngắn. Thử `qwen2.5:1.5b` chỉ để kiểm tra máy yếu, cấu hình lại model và đánh giá chất lượng riêng. |
| FFmpeg ENOENT | Chạy lại hai dòng gán đường dẫn FFmpeg/ffprobe trong đúng terminal worker. |
| Admin trả 403 Origin | Dùng URL khớp `APP_URL` rồi khởi động lại web sau khi sửa `.env`. |
| Cổng DB 5433 đã dùng | Dùng PostgreSQL đang có và đổi `DATABASE_URL`, hoặc dừng đúng tiến trình DB local cũ. |
| Máy chặn ghi vào Documents | Clone vào một thư mục development có quyền ghi; không thay đổi chính sách bảo vệ Windows toàn hệ thống. |

Để dừng local: Ctrl+C trong terminal worker, web, TTS và DB. Local storage chỉ phục vụ demo trên máy này; public site hoạt động khi máy tắt cần hosting, database và object storage riêng theo [kiến trúc](../architecture/overview.md).
