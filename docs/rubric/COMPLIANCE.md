# Ma trận tuân thủ rubric — Ghiền Audio

Ngày lập: 13/10/2026, múi giờ Asia/Bangkok. Nguồn yêu cầu: [rubric gốc đã lưu](rubric-source.md), từ [Google Docs do người dùng cung cấp](https://docs.google.com/document/d/17evZf7TPiTJqw-4n0xH_9l0PQuXZAKcc/edit). Mục tiêu chuẩn bị hồ sơ là Mức 5; tài liệu này **không tự chấm điểm hoặc xác nhận đã đạt Mức 5**.

## Phạm vi và độ tin cậy của minh chứng

**Cập nhật sau triển khai kỹ thuật ngày13/10/2026:** baseline dưới đây làv83. Đợt mới đã bổ sung SRS/SDD,115 test unit/integration/API,10E2E desktop/mobile (có MP3 thật), coverage97,78% core, linter0/0, Gitleaks0, duplication0,35%, production audit0 và readinessDB/R2. Xem [biên bản kết quả và giới hạn](VERIFICATION.md), [kế hoạch kiểm thử](TESTING.md), [CI/CD vận hành](OPERATIONS.md), [nhật ký AI](AI_USAGE_LOG.md). Các nhận xét “chưa đo” trong bảng baseline không thay kết quả mới, còn chữ ký/UAT/PR review/auto CD/alert chưa được suy là đã hoàn tất.

Website public được rà soát là mã nguồn `C:/Users/phuc/Documents/ChatGPT/ghiền audio/work/ghien-audio-site`, HEAD `6a25074f2765f6e0640089125b4cedc41bc1752c`, tương ứng bản 83 trong [lịch sử giao diện](../../GHIEN_AUDIO_LICH_SU_GIAO_DIEN.md). Dự án Sites: `appgprj_6abd46ead8d08191b5b8579454042a96`. URL được ghi trong hồ sơ cũ: `https://ghien-audio.daithien-long-tanlon.chatgpt.site`. Mã nguồn public dùng React/App Router/Vinext, D1 và R2. Scaffold Next.js/PostgreSQL tại thư mục chat là backend local khác; không dùng sơ đồ hay test của scaffold này để suy ra chất lượng bản public.

Các nhãn sau phải được giữ trong mọi báo cáo:

| Nhãn | Ý nghĩa |
| --- | --- |
| QUAN SÁT MÃ | Đã đọc tệp hoặc cấu hình ở revision nêu trên; chứng minh có cài đặt, chưa chứng minh chạy đúng. |
| GHI NHẬN LỊCH SỬ | Hồ sơ cũ mô tả đã build/test/deploy. Cần log hoặc artifact gốc để dùng làm kết quả đo. |
| CHƯA XÁC MINH | Chưa thực hiện phép đo hoặc chưa nhận minh chứng tương ứng trong đợt rà soát này. |
| CẦN NGƯỜI THẬT | Chữ ký, khảo sát, đánh giá học thuật, review, thực nghiệm hoặc xác nhận phải do người có vai trò thực thực hiện. |
| MẪU/ĐỀ XUẤT | Đã chuẩn bị biểu mẫu hoặc ngưỡng để thảo luận; chưa phải dữ liệu đã thu hoặc cam kết đã ký. |

Không suy từ số phiên bản Sites ra số triển khai tự động. Không suy từ test có trong repository ra test đã PASS. Không suy từ website công khai ra có người dùng thật. Không suy từ tài liệu mới viết ra đã ký trước mốc 50% thời gian. Tại thời điểm rà soát đọc mã, chưa xác minh được `git status` của checkout public vì thao tác ngoài workspace bị hạn chế; không tuyên bố checkout sạch.

## Bốn bước bắt buộc trước khi áp dụng rubric

| Bước | Hồ sơ/điều kiện | Tình trạng đã biết | Việc cần hoàn tất |
| --- | --- | --- | --- |
| 1 | Giảng viên đăng ký mục tiêu, đầu ra, phạm vi, công nghệ, khối lượng/thời gian/số sinh viên; bộ môn duyệt. | Chưa được cung cấp. | Nộp phiếu và kết luận duyệt có thật. |
| 2 | Sinh viên chọn đề tài đã duyệt, xác nhận đầu ra/khối lượng; nhóm có phân công từ đầu. | Chưa được cung cấp. | Nộp phiếu đăng ký, thành viên và phân công. |
| 3 | Báo cáo tối thiểu một lần/tuần; chốt sản phẩm và metric bằng văn bản chậm nhất khi qua 50% thời gian, có chữ ký sinh viên/GVHD; bộ môn rà soát. | Chưa có lịch kỳ học, ngày bắt đầu/kết thúc, sổ xác nhận, bản ký hoặc kết luận bộ môn trong hồ sơ đã đọc. | Kiểm tra hồ sơ gốc trước; nếu thiếu/chậm, ghi trung thực và xin kết luận GVHD/bộ môn. Không ghi lùi ngày. |
| 4 | Hội đồng chấm theo sản phẩm đã chốt, thực hiện kiểm tra Mục 6, ghi phiếu từng thành viên và biên bản. | Chưa diễn ra trong đợt rà soát. | Chuẩn bị hồ sơ, cấp quyền và demo; hội đồng quyết định mức/điểm. |

## Đối chiếu từng tiêu chí

| Tiêu chí / tối đa | Điều kiện Mức 5 cần chứng minh | Minh chứng đã thấy ở v83 | Khoảng thiếu và bằng chứng cần nộp |
| --- | --- | --- | --- |
| TC1 / 10 | Nhu cầu kiểm chứng ≥3 bên liên quan hoặc ≥30 phiếu; bối cảnh, chân dung, phạm vi rõ; so sánh ≥3 giải pháp; ≥5 KPI chốt ở Bước 3 và giữ nhất quán. | README/lịch sử mô tả truyện audio và luồng nghe; đây là mô tả sản phẩm. | CẦN NGƯỜI THẬT: dữ liệu khảo sát, biên bản, bảng so sánh có nguồn đã đọc, bản KPI đã ký đúng hạn. |
| TC2.1 / 10 | 100% story/use case có AC; quy trình, business rules, từ điển đầy đủ; ≥4 loại sơ đồ khớp 100% mã; ≥5 NFR định lượng; giải thích lựa chọn/thay thế, ghi lý do thay đổi. | Có mô-đun UI, API, auth, admin, D1/R2 và migration. Code có kiểm tra quyền, input, revision, trạng thái xuất bản. | SRS/SDD của **bản public**, truy vết AC → code → test, NFR đã chốt; kiểm tra ngẫu nhiên 5 điểm và biên bản khớp sơ đồ. Sơ đồ backend local cũ chưa đủ cho bản public. |
| TC2.2 / 10 | 100% chức năng chính cam kết ổn định; khối lượng ≥100%; production/staging công khai có người thật; demo trực tiếp 0 lỗi; validation/quyền/log/ngoại lệ/biên/responsive. | QUAN SÁT MÃ: catalog/search/detail/player, auth, thư viện/tiến độ, bình luận/hồ sơ, admin chương MP3. Lịch sử bản 83 ghi deploy succeeded và đo PC. | Bản cam kết làm mẫu số, UAT có biên bản, demo/khả dụng thực tại thời điểm bảo vệ, người dùng thật, kiểm thử empty/offline/timeout và môi trường khác nhau. Chưa có tỷ lệ hoàn thành hợp lệ. |
| TC2.3 / 5 | Log AI đầy đủ đối chiếu commit; giải thích đúng 100% ≥5 vị trí; ≥5 lỗi AI tự phát hiện kèm nguyên nhân/commit sửa; review/tài liệu chính thức/license/dữ liệu nhạy cảm có quy trình. | Lịch sử công khai ghi tạo bìa bằng image_gen; docs có prompt bìa. Đợt hiện tại có hỗ trợ AI đọc rubric/tạo tài liệu. | AI Usage Log bao phủ kỳ học, phần AI sinh và sinh viên sửa, 5 lỗi **thực sự** có chain bằng chứng, vấn đáp người học. Không chọn cam kết không dùng AI khi đã có dùng AI. |
| TC2.4 / 10 | Convention; 0 lint; 0 Blocker/Critical; duplication ≤3%; ≥90% tuần có commit; ≥90% thay đổi qua PR có review; 0 secret; env; handover và debt plan. | Có `lib/`, `components/`, `app/`, ESLint, TS, README, env example; secret đọc từ binding/env. API catch-all và một số lib viết rất dày; commit hiện đọc có thông điệp “Update Site source”. | Cần báo cáo lint/static/duplication/secret thực, mã/CI khớp SHA, khoảng kỳ học và số tuần, lịch PR/reviewer thật. Cần convention/handover cho Ghiền Audio và kế hoạch tách API. Chưa đo 0 issue/0 secret. |
| TC2.5 / 5 | ≥4 tầng test; coverage lõi ≥70%; tự động hóa ≥70%; CI cuối 100% PASS; 0 defect Critical/Blocker; bug lifecycle/regression; truy vết AC, ca âm/biên. | Có `scripts/test-auth.mjs`, `test-admin.mjs`, `test-cloud-chapters.mjs`, `test-collections.mjs`, `test-community.mjs`, `test-preview-import.mjs`, `test-release-status.mjs`, password/mail tests. Script cloud chapter kiểm tra quyền/CSRF/MP3/revision/sync. | Chưa có coverage/báo cáo CI cuối trong hồ sơ đã đọc. HTTP scripts cần server/fixture local, không được mặc nhiên chạy trên production. Lập inventory test, denominator automation, ít nhất 4 tầng và bug tracker có trạng thái thực. |
| TC2.6 / 5 | ≥6 chặng build → lint/static → test → security/dependencies → đóng gói (Docker) → auto deploy; xanh ≥90%; ≥10 auto deploy trải tiến độ; commit→staging ≤15 phút; secrets, version/rollback; health/log tập trung/alert. | Có `npm run build`, `.openai/hosting.json`, Sites execution profile portable, D1/R2; API `/api/health` trả status; lịch sử nhiều version và rollback. | Chưa thấy CI file chạy được trong mã v83 đã đọc. Sites publish có phiên bản chưa tự chứng minh 6 chặng, Docker hoặc tự động hóa. Health status chưa probe DB/R2; cần lưu run/deploy/latency/log/alert kiểm chứng. Nếu dùng cách đóng gói Sites thay Docker, GVHD phải chốt điều chỉnh metric bằng văn bản, không tự coi tương đương. |
| TC2.7 / 5 | ≥10 người thật đúng đối tượng, không chỉ bạn cùng lớp; kế hoạch đo trước; success ≥90%; SUS ≥80 hoặc CSAT/NPS tương đương; ≥1 cải tiến đã đo lại, so sánh trước–sau. | Các lịch sử UI/QA chỉ phản ánh kiểm thử người phát triển; không có hồ sơ thực nghiệm mục tiêu được cung cấp. | CẦN NGƯỜI THẬT: danh sách ẩn danh/biên bản, tác vụ, raw responses, tính metric, phản hồi → issue → thay đổi → retest trước–sau. Không dùng agent/fixture thay người dùng. |
| TC3 / 10 | Mạch lạc, sai lệch thời gian ≤5%; demo trực tiếp môi trường đã deploy 0 lỗi; slide ít chữ; hình CI/coverage/thực nghiệm; nói và tương tác tốt. | Chưa có slide/buổi diễn tập trong hồ sơ đã đọc. | Chuẩn bị theo [DEFENSE.md](DEFENSE.md); đo thời gian theo hạn do hội đồng quy định, demo đúng đầu ra đã chốt; minh chứng hình phải lấy từ log/đo thực. |
| TC4 / 10 | Lập luận vấn đề→lý thuyết→giải pháp→thực nghiệm→bàn luận→kết luận; ≥5 tài liệu ngoại ngữ chất lượng có vận dụng/phản biện; trùng lặp ≤20% loại trích dẫn hợp lệ; 0 lỗi; 100% hình/bảng đánh số/chú thích/dẫn chiếu; một chuẩn trích dẫn. | Có tài liệu kỹ thuật và lịch sử thay đổi, chưa có luận văn/báo cáo trùng lặp nộp. | Luận văn dùng đúng source public, 5 nguồn **đã đọc và vận dụng**, bibliography + vị trí dẫn, report checker thật, rà soát bản in. Không tự tạo tỷ lệ trùng lặp. |
| TC5 / 15 | ≥90% câu trả lời đúng trọng tâm; ≥95% câu kỹ thuật chính xác; giải thích AI, verification/thay thế, giới hạn và khắc phục, phản biện theo mục tiêu. | Code cung cấp các điểm giải thích cụ thể; năng lực sinh viên chưa được đánh giá. | Diễn tập hỏi ngẫu nhiên + phiếu, không học thuộc kịch bản mẫu; hội đồng ghi tỷ lệ thật. |
| TC6 / 5 | Kết quả nổi bật có minh chứng hợp lệ và sinh viên giải thích được vai trò; không chia 5 mức. | Có sản phẩm/bản deploy theo lịch sử; chưa có giải thưởng/bài báo/xác nhận tổ chức/IP/merged PR ngoài dự án hoặc bằng chứng vượt KPI. | CẦN NGƯỜI THẬT: nộp chứng nhận hoặc dữ liệu thật. Website public/commit nội bộ tự nó không chứng minh thành tích TC6. Hội đồng xét 1–5 điểm/kết quả, tổng ≤5. |

## Ngưỡng đo tham chiếu M3–M5

Các ngưỡng dưới đây chép về số lượng từ Mục 5. Mức 5 còn đòi hỏi các điều kiện mô tả ở Mục 4; vượt một số ngưỡng không tự đạt mức. GVHD có thể điều chỉnh cho đặc thù đề tài tại Bước 3 bằng văn bản; giữ cả ngưỡng gốc và ngưỡng điều chỉnh.

| Mã / metric | M3 | M4 | M5 | Phép đo / nguồn |
| --- | --- | --- | --- | --- |
| TC1 bên liên quan | ≥1 | ≥2 | ≥3 hoặc ≥30 phiếu | Biên bản/phản hồi thật |
| TC1 giải pháp so sánh | ≥1 | ≥2 | ≥3 | Bảng có nguồn và khoảng trống |
| TC1 KPI đã chốt | 1 | ≥3 | ≥5 | Bản ký Bước 3 |
| TC2.1 story/use case có AC | ≥50% | ≥80% | 100% | AC có đủ điều kiện test / tổng story đã chốt |
| TC2.1 loại sơ đồ | ≥2 | ≥3 | ≥4 | SDD và source đối chiếu |
| TC2.1 NFR định lượng | ≥1 | ≥3 | ≥5 | NFR có đơn vị, ngưỡng, tải, cách đo |
| TC2.1 sơ đồ khớp code | ≥60% | ≥80% | 100% | 5 điểm ngẫu nhiên, biên bản |
| TC2.2 chức năng cốt lõi chạy | ≥70% | ≥85% | 100% | UAT/demo / chức năng đã cam kết |
| TC2.2 blocker khi demo | ≤2 | ≤1 | 0 | Ghi nhận hội đồng; Mục 4 M5 yêu cầu demo không lỗi |
| TC2.2 môi trường | Local | Staging công khai | Production có người dùng thật | URL + trạng thái + dùng thực; Mục 4 cho production hoặc staging công khai có người dùng |
| TC2.2 khối lượng hoàn thành | ≥70% | ≥90% | ≥100% | Nghiệm thu / khối lượng Bước 3 |
| TC2.3 AI log | Có, sơ lược | Đủ mục | Đủ và đối chiếu commit | Tool, phạm vi, prompt, AI sinh, tự sửa |
| TC2.3 giải thích code AI | ≥60% | ≥80% | 100% | Vấn đáp ≥5 vị trí |
| TC2.3 lỗi AI đã sửa | ≥1 | ≥3 | ≥5 và nguyên nhân | Log + commit sửa lỗi thật |
| TC2.3 không dùng AI | — | — | Trọn 5,0 điểm khi cam kết/tiến độ nhất quán | Không áp dụng trung thực cho lần làm việc có AI này |
| TC2.4 lint / 1.000 dòng | ≤20 | ≤5 | 0 | Log linter + dòng source tính |
| TC2.4 Blocker/Critical static | ≤5 | ≤2 | 0 | Severity/tool config được công bố |
| TC2.4 duplication | ≤10% | ≤5% | ≤3% | Báo cáo công cụ với phạm vi mã |
| TC2.4 tuần có commit | ≥50% | ≥75% | ≥90% | Tuần có commit / tổng tuần kỳ học |
| TC2.4 thay đổi qua PR review | ≥30% | ≥60% | ≥90% | Change có PR đã review / tổng change theo quy ước chốt |
| TC2.4 secret lộ repo | ≤2 | ≤1 | 0 | gitleaks/truffleHog hoặc công cụ phù hợp; M4 cần thu hồi secret |
| TC2.5 coverage dòng lõi | ≥30% | ≥50% | ≥70% | Report dòng được thực thi/tổng dòng lõi |
| TC2.5 automation | ≥20% | ≥50% | ≥70% | Test case tự động / toàn bộ inventory |
| TC2.5 pass CI cuối | ≥80% | ≥95% | 100% | Report pipeline cuối, không bỏ failure/skipped khỏi hồ sơ |
| TC2.5 defect Critical/Blocker mở | ≤3 | ≤1 | 0 | Bug tracker tại mốc bảo vệ |
| TC2.5 tầng test | ≥1 | ≥2 | ≥4 | Unit/integration/API/E2E-UI/NFR có test thực thi |
| TC2.6 chặng pipeline | ≥2 | ≥4 | ≥6 | Workflow và log từng chặng |
| TC2.6 pipeline thành công | ≥60% | ≥80% | ≥90% | Run xanh / toàn bộ run trong cửa sổ chốt |
| TC2.6 auto deploy trong kỳ | ≥1 | ≥5 | ≥10 | Event tự động độc lập, trải theo tiến độ |
| TC2.6 commit→staging | ≤60 phút | ≤30 phút | ≤15 phút | Staging ready time − commit time; Mục 4 M3 không thêm ngưỡng riêng |
| TC2.6 giám sát | Không có | Health check | Monitoring và cảnh báo | Health/log tập trung/alert với event chứng minh |
| TC2.7 người mục tiêu | ≥3 | ≥5 | ≥10 | Danh sách ẩn danh/biên bản |
| TC2.7 task success | ≥60% | ≥80% | ≥90% | Task thành công / task hợp lệ được lên lịch |
| TC2.7 SUS | ≥55 | ≥68 | ≥80 | Công cụ chuẩn và phiếu raw; tương đương CSAT/NPS phải chốt cách đổi |
| TC2.7 vòng cải tiến | 0 | ≥1, chưa đo lại | ≥1, đo trước–sau | Issue/release và cohort/điều kiện đo |
| TC3 sai lệch thời gian | ≤20% | ≤10% | ≤5% | abs(thực tế − quy định) / quy định |
| TC3 demo | Video/ảnh | Trực tiếp, lỗi nhỏ | Trực tiếp môi trường thật, không lỗi | Biên bản |
| TC4 tài liệu ngoại ngữ dùng | ≥2 | ≥3 | ≥5 | Bibliography và đoạn vận dụng |
| TC4 trùng lặp luận văn | ≤30% | ≤25% | ≤20% | Report checker, loại trích dẫn hợp lệ |
| TC4 chính tả/định dạng | ≤15 | ≤5 | 0 | Rà soát bản in theo mẫu Khoa |
| TC4 hình/bảng đánh số/dẫn | ≥70% | ≥90% | 100% | Danh sách hình/bảng và vị trí dẫn |
| TC5 câu đúng trọng tâm | ≥60% | ≥80% | ≥90% | Phiếu hội đồng |
| TC5 câu kỹ thuật trả lời được | ≥50% | ≥75% | ≥95% | Phiếu hội đồng; M5 yêu cầu chính xác |
| Quy trình báo cáo | ≥0,5 lần/tuần | ≥0,8 lần/tuần | ≥1,0 lần/tuần | Sổ GVHD; Bước 3 yêu cầu tối thiểu 1 lần/tuần |
| Chốt sản phẩm/metric trước mốc 50% | Bắt buộc | Bắt buộc | Bắt buộc | Bản chữ ký và kết luận bộ môn |

TC6 không có ngưỡng M3–M5 trong nguồn. Bảng dưới là **khoảng chấm do rubric quy định**, không phải điểm được gán cho Ghiền Audio.

| Mức | Tỷ lệ đạt | Thang 10 | Thang 15 | Thang 5 |
| --- | --- | --- | --- | --- |
| M5 | 90–100% | 9,0–10 | 13,5–15 | 4,5–5,0 |
| M4 | 75–89% | 7,5–8,5 | 11,5–13,0 | 3,75–4,25 |
| M3 | 60–74% | 6,0–7,0 | 9,0–11,0 | 3,0–3,5 |
| M2 | 40–59% | 4,0–5,5 | 6,0–8,5 | 2,0–2,75 |
| M1 | 0–39% | 0–3,5 | 0–5,5 | 0–1,75 |

Bước điểm nhỏ nhất: 0,5 cho thang 10/15; 0,25 cho thang 5. Khi thiếu bằng chứng ở ranh giới hai mức, chọn mức thấp hơn; thiếu hồ sơ của tiêu chí thì không xếp M4 trở lên. Điểm TC2 = tổng 7 phần, tối đa 50; tổng tối đa 100; hệ 10 = tổng/10. Hội đồng áp dụng G/V trước khi tính tổng.

M1–M2 ở Mục 4 còn có các ngưỡng/điều kiện sau; giữ nguyên khi đối chiếu, không dùng mục tiêu M5 để bỏ qua mức thấp:

| Tiêu chí | M2 | M1 |
| --- | --- | --- |
| TC1 | Không tiếp xúc người thực, không so sánh/KPI, phạm vi mơ hồ. | Không xác định bài toán/người dùng, trùng lặp/sao chép hoặc không giải thích lý do/giá trị. |
| TC2.1 | Chức năng rời rạc không AC/NFR; sơ đồ sai/không khớp; AI design dùng gần nguyên trạng. | Không có phân tích/thiết kế hoặc không giải thích được. |
| TC2.2 | 40–70% chức năng; nhiều màn hình tĩnh/giả; demo phải restart/bỏ bước, khối lượng dưới cam kết. | <40% chức năng, không chạy/demo được hoặc không phù hợp đầu ra/khối lượng/số sinh viên. |
| TC2.3 | Không log/không khớp commit; giải thích code <60%; không có ví dụ kiểm chứng. | Giải thích code <40% hoặc không giải thích mô-đun cốt lõi; xem Mục 6. |
| TC2.4 | Code lộn xộn/hardcode, không static, lộ key/thông tin; <50% tuần có commit, dồn cuối kỳ. | Không kiểm soát chất lượng, source không build hoặc không cấp quyền hội đồng. |
| TC2.5 | Vài test mẫu/sinh tự động chưa chạy; chỉ happy path; không coverage hay execution evidence. | Không test, hoặc chỉ chạy tay không tài liệu. |
| TC2.6 | Có config nhưng không chạy/đang lỗi; deploy toàn bộ thủ công. | Không CI/CD; chỉ máy cá nhân. |
| TC2.7 | <3 người, phản hồi cảm tính không evidence, thực nghiệm hình thức. | Không thực nghiệm người dùng. |
| TC3 | Rời rạc/đọc slide; sai lệch thời gian >20%; demo không ra luồng chính. | Không trình bày được/không demo. |
| TC4 | <2 nguồn ngoại ngữ hoặc trích dẫn sai; không tóm tắt được; nội dung/hình thức không đạt mẫu. | Trùng lặp vượt ngưỡng hoặc không giải thích được; xem Mục 6. |
| TC5 | Đúng trọng tâm 40–59%; đa số câu kỹ thuật không trả lời; né câu hỏi. | Không trả lời cơ bản về sản phẩm/luận văn; kích hoạt Mục 6. |

Mục 4 và Mục 5 được giữ đồng thời: M3 TC2.5 mô tả coverage ≥30% **hoặc** kiểm thử thủ công có kịch bản, nhưng vẫn có yêu cầu tầng tự động/automation/pass; M3 TC2.6 mô tả build/test CI với deploy thủ công **hoặc** auto deploy không test, còn bảng metric có ≥1 auto deploy. TC2.2 mô tả M2 40–70% và M3 ≥70% chồng tại 70%; không tự phân xử điểm ở ranh giới. Giảng viên/hội đồng xác nhận cách áp dụng theo minh chứng và nguyên tắc chọn mức thấp khi thiếu bằng chứng.

TC6 có bảy loại kết quả được xem xét: bài báo/hội nghị đã chấp nhận hoặc công bố; giải học thuật/khởi nghiệp/hackathon cấp Khoa/Trường trở lên; tổ chức/doanh nghiệp dùng thực có văn bản; đăng ký sở hữu trí tuệ/bản quyền phần mềm/giải pháp hữu ích; PR được merged vào dự án bên ngoài hoặc dự án được cộng đồng dùng; kết quả vượt xa KPI đã ký có số liệu; kỹ thuật mới so với giải pháp hiện có được hội đồng ghi nhận. Mỗi kết quả phải có minh chứng và sinh viên giải thích được vai trò; mức cộng do hội đồng xét, 1–5/kết quả và tổng ≤5.

## G1–G10: quy tắc chặn điểm

| Mã | Điều kiện nguyên tắc | Hệ quả | Kiểm tra cần làm cho Ghiền Audio |
| --- | --- | --- | --- |
| G1 | Không hoàn thành cam kết/metric trước mốc 50%, hoặc bộ môn kết luận chưa rõ. | Không đủ điều kiện bảo vệ; Không đạt. | Xem bản ký gốc và kết luận bộ môn; tài liệu lập hôm nay không chứng minh lịch sử. |
| G2 | Báo cáo <0,5 lần/tuần. | TC2.2 và TC2.4 mỗi tiêu chí giảm 1 mức. | Đếm tuần kỳ học và lần có xác nhận. |
| G3 | Không có AI log và cũng không có cam kết không dùng AI. | TC2.3 tối đa M2, ≤2,75. | Nộp AI log thật; không khai không dùng AI. |
| G4 | AI log mâu thuẫn Git/vấn đáp. | TC2.3 = 0; kích hoạt Mục 6. | Đối chiếu prompt/source/commit/người sửa; giữ chỗ chưa biết. |
| G5 | Không có test tự động nào và không có tài liệu test thủ công. | TC2.5 tối đa M1, ≤1,75. | Inventory + mã + report thực thi, kịch bản thủ công. |
| G6 | Không có pipeline CI/CD chạy được khi bảo vệ. | TC2.6 tối đa M2, ≤2,75. | Run thật tại SHA nộp và quyền xem log. |
| G7 | Không có thực nghiệm người thật. | TC2.7 tối đa M1, ≤1,75. | Người mục tiêu, biên bản/raw responses; UI QA của agent không thay thế. |
| G8 | Repo không cấp quyền hội đồng hoặc không build được từ source nộp. | TC2.2 và TC2.4 mỗi tiêu chí giảm 1 mức. | Người nhận xác nhận truy cập + build từ checkout mới. |
| G9 | Sản phẩm không tương xứng khối lượng/thời gian/số sinh viên đăng ký. | TC2.2 tối đa M2. | Phân công/khối lượng cam kết so nghiệm thu; không dùng số màn hình để suy ra khối lượng. |
| G10 | Kết luận V2 trở lên. | Áp dụng hệ quả Mục 6.2 trước tổng. | Hội đồng kiểm tra và ghi vị trí/đáp án thật. |

Đây là checklist rủi ro chưa kiểm chứng; không tự kết luận người học đã vi phạm G1–G10.

## V0–V4: làm chủ sản phẩm và đạo văn

| Mã | Dấu hiệu | Hệ quả rubric |
| --- | --- | --- |
| V0 | Giải thích toàn bộ mẫu ngẫu nhiên, phù hợp mục tiêu/phạm vi. | Chấm bình thường. |
| V1 | 1 nội dung không giải thích được/không phù hợp, thuộc phụ trợ. | Loại nội dung; tiêu chí chứa nội dung đó 0 điểm. |
| V2 | Nội dung không giải thích được thuộc mô-đun/chương chính. | Toàn bộ TC2 = 0; tiêu chí khác chấm bình thường. |
| V3 | Từ 2 vị trí trở lên không giải thích được/không phù hợp. | Toàn đồ án 0; chuyển xử lý theo quy chế đào tạo. |
| V4 | Trùng lặp vượt ngưỡng ngoài trích dẫn hợp lệ; code sao chép không khai nguồn/license; hoặc minh chứng/số liệu giả. | Toàn đồ án 0; chuyển xử lý theo quy chế đào tạo. |

Hội đồng chọn ngẫu nhiên ≥5 nội dung, gồm ≥2 nội dung luận văn và ≥3 code/minh chứng; sinh viên không biết trước. Mỗi nội dung tối đa 3 phút để giải thích làm gì, vì sao thuộc đề tài, nguồn dữ liệu/tham số/thư viện, tác động nếu bỏ. Ghi Đạt/Không đạt, đối chiếu checker và license, rồi kết luận. Với V1 trở lên phải ghi vị trí và lời trả lời làm căn cứ khiếu nại. Việc dùng AI không tự là đạo văn; khả năng giải thích thực và phạm vi đã chốt là yêu cầu.

## Sổ 12 hồ sơ bắt buộc

| STT | Hồ sơ phải nộp | Tiêu chí | Hiện có / khoảng thiếu | Đầu ra cần lưu |
| --- | --- | --- | --- | --- |
| 1 | Phiếu giảng viên/sinh viên + phân công | Bước 1, 2 | Chưa được cung cấp. | Scan/bản ký, kết luận duyệt, phân công theo người. |
| 2 | Sổ tiến độ hằng tuần có GVHD xác nhận | Bước 3 | Lịch sử release không thay sổ. | Tuần/ngày/kết quả/vướng mắc/kế hoạch/xác nhận. |
| 3 | Cam kết sản phẩm và metric trước 50% | Bước 3; TC1/2.2 | Chưa được cung cấp. | Ngày chốt, chữ ký, phiên bản, kết luận bộ môn. |
| 4 | Repo đầy đủ lịch sử; quyền hội đồng | TC2.2/2.4 | Có URL nhánh trong lịch sử; chưa xác minh quyền và toàn kỳ. | SHA nộp, Git export, quyền truy cập người nhận, clean-build log. |
| 5 | AI log hoặc cam kết không AI | TC2.3 | Có dấu vết AI; chưa có log đầy đủ. | AI log + commit/source mapping; mẫu ở HUMAN_EVIDENCE. |
| 6 | SRS/SDD + sơ đồ | TC2.1 | Source có kiến trúc; docs cũ có backend khác. | Tài liệu khớp bản public, AC/NFR/diagram trace. |
| 7 | Static, secret scan, convention | TC2.4 | Có config; chưa report đo của lần audit. | Raw log + report + tool/version/config/SHA + debt plan. |
| 8 | Test plan/cases/code/coverage/defects | TC2.5 | Có scripts; chưa inventory/coverage/CI report hoàn chỉnh được cung cấp. | AC mapping, report 4 tầng, coverage lõi, bug lifecycle. |
| 9 | Pipeline/run/deploy/environment | TC2.6 | Sites history tự ghi nhận; chưa chứng minh toàn bộ pipeline. | Workflow, run URLs, deploy IDs/timestamps, rollback/health/alert. |
| 10 | User experiment/tasks/cohort/raw/metric/improvement | TC2.7 | Chưa được cung cấp. | Người thật ẩn danh; trước–sau và issue/release link. |
| 11 | Luận văn similarity + references đánh dấu ngoại ngữ | TC4 | Chưa được cung cấp. | File nộp + report checker + bibliography + vị trí dùng. |
| 12 | Bài báo/giải/xác nhận sử dụng/IP/thành tích | TC6 | Chưa được cung cấp. | Minh chứng hợp lệ nếu có; ghi “chưa có” nếu không có. |

Mẫu trống là sự chuẩn bị, không phải hồ sơ đã hoàn thành. Report đo mới phải giữ ngày chạy, SHA, lệnh/tool/version, cấu hình, môi trường, raw output và người thực hiện; cập nhật trạng thái ở đây chỉ sau khi có đường dẫn bằng chứng.

## Quy ước đo và ưu tiên hoàn tất

1. Xác minh Bước 1–3 và G1 trước: ngày học, mốc giữa kỳ, bản cam kết và chữ ký là mẫu số của mọi tỷ lệ hoàn thành.
2. Chốt phạm vi source và cohort: website public, backend local, preview stories và audio đã publish phải phân biệt trong kế hoạch. Bộ truyện preview 0 chương không được tính là chức năng phát audio đã nghiệm thu.
3. Chốt cách đếm change/tuần/test case/module/run trước khi đo. Công bố generated/vendor/build files loại khỏi phân tích; không chọn lại mẫu số sau khi biết kết quả. Test skipped/blocked phải hiện riêng, không trình bày như PASS.
4. Đóng technical gaps: clean build, lint/static/secret/duplication, tests/coverage, CI/deploy/monitoring; giữ raw artifacts tại SHA thật. Chỉ phân loại Critical/Blocker theo quy tắc công bố, không tự hạ severity để đạt ngưỡng.
5. Thu hồ sơ do con người thực hiện: khảo sát, PR review, UAT, ≥10 người dùng và đo trước–sau. Không tạo commit giả/đẩy ngày commit lùi/quay lại tạo review giả để làm đẹp tỷ lệ.
6. Hoàn thiện luận văn, tài liệu tham khảo, slide và diễn tập ngẫu nhiên. Theo [HUMAN_EVIDENCE.md](HUMAN_EVIDENCE.md) và [DEFENSE.md](DEFENSE.md).

Nếu một ngưỡng chưa đạt hoặc không thể bù lịch sử, ghi giá trị thật cùng phương án cải thiện/điều chỉnh được GVHD chấp thuận. Hạn chế này không được che bằng điểm tự chấm.
