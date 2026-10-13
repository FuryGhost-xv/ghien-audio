# Hướng dẫn báo cáo, thuyết trình và bảo vệ — Ghiền Audio

Ngày chuẩn bị: 13/10/2026. Theo [rubric gốc](rubric-source.md), [COMPLIANCE.md](COMPLIANCE.md) và [mẫu hồ sơ người thực hiện](HUMAN_EVIDENCE.md). Tài liệu này là hướng dẫn chuẩn bị; chưa phải slide đã trình bày, luận văn đã kiểm tra trùng lặp hoặc biên bản bảo vệ.

## Thông điệp phải thống nhất

Mở đầu bằng vấn đề thực và đầu ra **đã ký ở Bước 3**, sau đó chứng minh giải pháp bằng số liệu có nguồn. Ghiền Audio có website công khai phục vụ khám phá, phát audio, tiếp tục nghe và quản lý nội dung trên cloud. Nếu đề tài còn cam kết luồng import/dịch/TTS/QC ở backend local, cần minh chứng riêng cho luồng đó; không lấy website public thay nghiệm thu model/voice/pipeline chưa được thực thi.

Phân biệt rõ source public `C:/Users/phuc/Documents/ChatGPT/ghiền audio/work/ghien-audio-site` với monorepo backend local tại thư mục chat. Mốc rà soát mã public hiện tại là v83, HEAD `6a25074f2765f6e0640089125b4cedc41bc1752c`; khi nộp phiên bản mới, cập nhật SHA thực tế trong slide, báo cáo và artifact. Không ghép screenshot từ version này với report test của version khác mà không nêu rõ.

Mục tiêu M5 không phải kết luận đạt M5. Khi chưa có người dùng, coverage, chữ ký hoặc log CI, trình bày trạng thái thiếu cùng kế hoạch/bằng chứng bổ sung; không chuyển mục tiêu sang kết quả.

## Cấu trúc luận văn theo TC4

Tuân theo mẫu Khoa/Trường thực tế được cung cấp; đề xuất phần nội dung dưới đây không thay quy định hình thức của đơn vị.

| Phần | Nội dung cần viết bằng lập luận | Minh chứng phải gắn |
| --- | --- | --- |
| 1. Vấn đề và mục tiêu | Bối cảnh, ≥3 bên liên quan hoặc ≥30 phiếu; chân dung, nhu cầu, phạm vi làm/không làm; so sánh ≥3 giải pháp; khoảng trống. | Raw khảo sát/biên bản, nguồn giải pháp, requirement từ phát hiện. |
| 2. Cơ sở lý thuyết và nghiên cứu liên quan | Kiến thức cần cho audio web, state/progress, quyền, dữ liệu và vận hành; phân tích lựa chọn so với giải pháp thay thế. | ≥5 tài liệu ngoại ngữ chất lượng được đọc, vận dụng và có thể phản biện. |
| 3. Yêu cầu và thiết kế | 100% story/use case có AC; quy trình nghiệp vụ, rules, data dictionary; ≥5 NFR định lượng; ≥4 loại sơ đồ. | SRS/SDD public; AC→source→test; kiểm tra sơ đồ khớp code. |
| 4. Hiện thực và kiểm soát AI | Những mô-đun chính, invariant, error paths, validation/quyền; lý do nhận/sửa/bỏ output AI. | Tệp/dòng tại SHA nộp, AI Usage Log, ≥5 lỗi AI thật/commit sửa, source/license. |
| 5. Kiểm thử và chất lượng | Kế hoạch ≥4 tầng, ca âm/biên, coverage lõi ≥70%, automation ≥70%, CI cuối 100% PASS, 0 Critical/Blocker; lint/static/duplication/secret. | Report raw theo tool/version/config/SHA, bug tracker và regression. |
| 6. CI/CD và vận hành | ≥6 chặng, xanh ≥90%, ≥10 auto deploy trải tiến độ, commit→staging ≤15 phút, health/log tập trung/alert; rollback. | Workflow chạy thật, run/deploy timestamps, monitoring/alert event, rollback record. |
| 7. Thực nghiệm người dùng | Protocol chốt trước, ≥10 người đúng mục tiêu, task success ≥90%, SUS ≥80 hoặc tương đương đã ký, ≥1 vòng cải tiến đo lại. | Người ẩn danh, raw task/phiếu, phép tính, issue/release, bảng trước–sau. |
| 8. Bàn luận | Mục tiêu nào đạt/chưa đạt, yếu tố gây sai lệch, trade-off, hạn chế mẫu/thiết bị/phạm vi; so với giải pháp ban đầu. | Dữ liệu thật, phạm vi đã ký, defect/nợ kỹ thuật; không tổng quát quá cỡ mẫu. |
| 9. Kết luận và hướng tiếp | Đầu ra nghiệm thu so cam kết, phần đóng góp của từng người, hướng khắc phục khả thi và thứ tự ưu tiên. | UAT/khối lượng/commit/phân công; thành tích TC6 nếu có thật. |
| Phụ lục | Sổ tuần, phiếu ký, logs, test inventory, rubric matrix, AI log, glossary/dictionary, hướng dẫn tiếp nhận. | 12 hồ sơ bắt buộc ở Mục 8 rubric. |

Không viết phần kết quả theo số dự kiến. Nếu thí nghiệm chưa chạy, phần đó mang tên kế hoạch và ghi CHƯA ĐO. Bảng dữ liệu phải đủ cho người đọc tính lại metric. Phân tách observations ở source, báo cáo lịch sử và kết quả mới đo.

M5 TC4: tỷ lệ trùng lặp ≤20% ngoài trích dẫn hợp lệ; 0 lỗi chính tả/định dạng; 100% hình/bảng có số, chú thích và dẫn chiếu trong nội dung; một chuẩn trích dẫn thống nhất. Dùng công cụ kiểm tra trùng lặp được Khoa chấp nhận và giữ report gốc/config/ngày/file hash. Không dùng secret scan hoặc duplication source thay report similarity luận văn.

## Chọn và vận dụng tài liệu ngoại ngữ

Với mỗi tài liệu, lưu tác giả/tổ chức, tiêu đề, phiên bản/ngày, URL hoặc định danh, ngày đọc, đoạn ý được vận dụng và vị trí dẫn trong báo cáo. Ưu tiên tài liệu kỹ thuật chính thức đúng version, tiêu chuẩn/giáo trình hoặc bài báo gốc. Sinh viên phải tóm tắt được ý, lý do áp dụng và giới hạn.

Năm nhóm cần tìm nguồn phù hợp: lifecycle/layout/state của React/App Router/Vinext; D1 transactions/batch và cạnh tranh ghi; R2/HTTP Range để phát/tua; session/auth/password và same-origin; phương pháp thực nghiệm/SUS. Đây là **danh sách tìm nguồn**, chưa phải năm tài liệu đã được đọc. Không tạo metadata, DOI hay trích dẫn không có thật.

Một nguồn phương pháp đã đọc cho biểu mẫu lần này: [John Brooke (1996), SUS — A quick and dirty usability scale, bản do tác giả cung cấp](https://www.researchgate.net/publication/319394819_SUS_--_a_quick_and_dirty_usability_scale). Nguồn này hỗ trợ cách chấm SUS trong HUMAN_EVIDENCE; việc đưa vào danh mục luận văn cần sinh viên đọc, hiểu và dẫn tại phần phương pháp thực nghiệm. Điểm SUS không thay task success rate.

## Dàn ý thuyết trình theo thời gian hội đồng quy định

Nhận thời lượng chính thức `T` từ hội đồng; không tự mặc định 10/15/20 phút. Mục tiêu TC3 M5: sai lệch ≤5%, tức thời gian trong khoảng `0,95T–1,05T`. Dàn ý dưới dùng tỷ trọng để điều chỉnh khi biết `T`; các nhóm cộng 100%.

| Nhóm slide / demo | Tỷ trọng T đề xuất | Câu cần trả lời | Hình/đồ thị nên dùng khi có artifact thật |
| --- | --- | --- | --- |
| Nhu cầu, phạm vi, cam kết | 15% | Ai gặp vấn đề gì? Có dữ liệu nào? Phần nào đã chốt? | Persona từ nghiên cứu, so sánh 3 giải pháp, 5 KPI đã ký. |
| Kiến trúc và trade-off | 15% | Vì sao thiết kế này phù hợp mục tiêu? Có phương án thay thế nào? | Context/component/ERD/sequence/deployment khớp source. |
| Demo luồng chính | 30% | Người nghe và admin hoàn tất nghiệp vụ ra sao? | Demo trực tiếp trên môi trường đã deploy, dữ liệu có audio và quyền. |
| Chất lượng, AI, CI/CD | 15% | Đã kiểm soát sai sót và bàn giao thế nào? | 1 lỗi AI thật→fix→regression; coverage; pipeline/run/rollback/alert. |
| Thực nghiệm và cải tiến | 15% | Người dùng thực đạt gì? Sửa gì? Hiệu quả sau sửa thế nào? | Bảng cohort, task success/SUS trước–sau từ dữ liệu thật. |
| Hạn chế và đóng góp | 10% | Điều gì chưa đạt? Vai trò của sinh viên? Bước tiếp khả thi? | Nợ kỹ thuật/metric chưa đạt; TC6 chỉ khi có minh chứng. |

Slide ít chữ, mỗi slide một lập luận gắn minh chứng. Tên biểu đồ, đơn vị, mẫu số, cỡ mẫu, ngày/SHA phải đọc được. Nói bằng hiểu biết của mình; không đọc slide hoặc khẳng định “AI đã làm nên em không rõ”. Minh chứng chưa có phải ghi thiếu, không thay bằng ảnh pipeline xanh/coverage/user feedback minh họa.

## Demo trực tiếp đúng nghiệp vụ

Chọn một môi trường đã deploy khớp SHA nộp và bộ dữ liệu được chuẩn bị. Tên truyện và chapter IDs trong kịch bản được điền sau khi xác minh dữ liệu thực. Đối với luồng admin cần thay đổi nội dung, dùng staging/truyện dành cho demo và kiểm tra quyền trước; người điều phối biết cách khôi phục.

| Bước demo | Đầu vào cần chuẩn bị | Hành vi phải chứng minh | Bằng chứng / giới hạn phải nói |
| --- | --- | --- | --- |
| 1. Khám phá | Truyện visible đúng thể loại/tác giả; truyện preview. | Search/filter mở đúng chi tiết; preview ghi chưa có audio và không phát giả. | UI + API theo dữ liệu hiện hành; label preview không phải audio đã nghiệm thu. |
| 2. Nghe | Truyện có chương PUBLISHED và audio hợp lệ, chapter 0 nếu có. | Phát/tua/tốc độ/chuyển chương; Nghe thử nếu đã có chapter 0. | Thời lượng/audio thật; không dùng bộ truyện 0 chương làm demo phát. |
| 3. Liên tục và tiếp tục | Track đang phát và tiến độ đã lưu. | Client navigation giữ playback; reload/return khôi phục tiến độ theo AC. | Instance/progress và sai số đo; reload có thể yêu cầu thao tác phát do browser. |
| 4. Cá nhân | Guest hoặc tài khoản demo theo requirement. | Follow/library/collection lưu đúng chủ thể; giải thích guest/account. | Không tuyên bố guest tự đồng bộ xuyên thiết bị. |
| 5. Cloud admin | Admin thật ở staging và MP3 demo có quyền. | Lưu nháp chưa public, publish mới public, sửa xung đột được báo; listener không có quyền. | Draft filtering, revision, audit; không làm lộ token/password. |
| 6. Chất lượng/vận hành | Run/artifact đã tồn tại, URL health và monitoring. | Mở pipeline/coverage/test thật, deploy version/rollback/alert record. | Report có SHA/time; publish Sites thủ công không tự là 6 chặng CI/CD. |

Chạy thử đúng luồng trước buổi bảo vệ, ghi lỗi thay vì bỏ qua. M5 đòi demo trực tiếp không lỗi; video/ảnh dự phòng chỉ giúp giải thích khi sự cố, không biến demo video thành M5. Nếu lỗi xảy ra, mô tả hành vi, phạm vi và cách khôi phục; không che bằng restart rồi tuyên bố không lỗi.

## Điểm mã v83 để sinh viên tự kiểm tra hiểu biết

Các vị trí dưới đây là gợi ý ôn tập, không phải bộ câu hỏi được bảo đảm sẽ xuất hiện. Hội đồng vẫn chọn ngẫu nhiên, sinh viên không biết trước. Dùng source tại SHA nộp để cập nhật tên hàm/dòng trước buổi bảo vệ.

| Vị trí source | Câu hỏi phải giải thích được | Bằng chứng sinh viên cần mở |
| --- | --- | --- |
| `components/shell.tsx`, `player-context.tsx` | Provider nằm ở đâu? Vì sao audio có thể sống qua client navigation? localStorage key tách identity thế nào? | Luồng render/refs/save/restore, test navigation và reload. |
| `app/api/[...path]/route.ts` — catalog/catalog-all/novels | Catalog visible và 45 truyện/trang khác nhau ra sao? Chương nháp bị lọc ở đâu? | Query/filter/sort; test trang 0/45/46/90/91 và chapter status. |
| `features/novels/domain/novel-status.ts` | Có audio dựa vào gì? Preview/default label và trạng thái Đang ra/Trọn bộ/Tạm dừng áp dụng khi nào? | `hasNovelAudio`, `audioReleaseStatus`, `novelStatusLabel`; AC 0 chương/chương publish. |
| `features/accounts/server/auth.ts`, `password-crypto.ts` | Session token và password có vai trò khác nhau thế nào? Same-origin bảo vệ thao tác nào? Rate limit tính theo gì? | Hàm thật + schema/cookie/rateLimit và test; không đoán thuật toán nếu chưa đọc. |
| `features/admin/server/admin.ts`, `admin-chapters.ts` | Quyền admin được kiểm tra trước mutation ở đâu? Revision tránh lost update thế nào? Trùng số chương bị chặn ra sao? | `requireAdmin`, input schema, revision/batch/unique migration, 401/403/409 tests. |
| `features/admin/server/admin-chapters.ts` — upload | Vì sao có giới hạn 50 MB, kiểm tra kiểu/byte đầu, dung lượng stream và ownership? Khi upload thất bại dọn gì? | `MAX_AUDIO_BYTES`, `uploadChapterAudio`, negative/partial upload tests. |
| API public media và admin media | Ai được đọc nháp? Vì sao Range cần 206/Content-Range? Audio hidden/published được lọc thế nào? | Query guards/R2 range/headers và HTTP test. |
| API sync, `managed_by` migration | Local publisher sync có thể ghi đè chương cloud không? metadata admin được giữ ở đâu? | Guards cloudIds/number/delete, `admin_overrides`, regression test. |
| `features/library/server/collections.ts`, `auth.ts` mergeGuest | Guest data nhập vào tài khoản thế nào? Tránh đọc dữ liệu tài khoản khác ra sao? | actor identity, query bindings, limits, timestamps, multi-account test. |
| `features/comments/server/comments.ts`, profile/comments UI | Chủ bình luận có sửa/gỡ được gì? Nhãn/ảnh hồ sơ lấy nguồn nào? | Quyền/validation/ownership, media MIME/key, tests. |
| `.openai/hosting.json`, scripts, build artifact | D1/R2 binding, secret, runtime/local profile nằm ở đâu? Sites deploy khác build thế nào? | Hosting config, env schema, build/run/deploy logs và rollback record. |
| `app/globals.css`, detail UI | Breakpoint PC/mobile và container query đảm bảo gì? Vì sao v83 chỉ đổi khoảng cách nút PC? | Rule cụ thể, screenshot/DOM measurements từng viewport, keyboard/overflow check. |

Một câu trả lời tốt nêu invariant, dữ liệu vào/ra, quyền, case lỗi, trade-off và test. Ví dụ khi hỏi revision: xác định số phiên bản đã đọc, điều kiện ghi có cùng phiên bản, HTTP 409 khi xung đột, batch/audit liên quan và lý do không ghi đè âm thầm. Người học phải mở và giải thích code thực của phiên bản mình nộp; đoạn ví dụ không thay khả năng vấn đáp.

## Diễn tập theo TC5 và kiểm tra Mục 6

Nhờ người hỏi độc lập chọn ≥5 nội dung, gồm ≥2 phần luận văn và ≥3 code/minh chứng, không báo trước vị trí. Mỗi nội dung tối đa 3 phút. Ghi nguyên lời trả lời và Đạt/Không đạt, dùng mẫu HUMAN_EVIDENCE. Thêm vòng ngẫu nhiên ≥5 vị trí AI sinh cho TC2.3; mục tiêu 100% đúng. Với TC5, mục tiêu ≥90% đúng trọng tâm và ≥95% câu kỹ thuật chính xác; mẫu số và câu sai phải được lưu.

Khung giải thích mỗi nội dung: nội dung làm gì; vì sao thuộc mục tiêu/phạm vi đã chốt; dữ liệu/tham số/thư viện đến từ đâu; đã kiểm chứng thế nào; bỏ nó đi ảnh hưởng gì; có phương án thay thế nào và giới hạn nào. Nếu chưa biết, nêu phần chưa biết và cách kiểm chứng, sau buổi diễn tập đọc/sửa/đo lại. Không học thuộc một lời giải thích do AI viết mà chưa hiểu.

Kết luận V0–V4 do hội đồng ghi: V1 một nội dung phụ trợ không giải thích được làm tiêu chí chứa nó 0; V2 phần chính làm toàn TC2 0; V3 từ hai vị trí trở lên hoặc V4 sao chép/giả dữ liệu làm toàn đồ án 0 và chuyển xử lý. Hồ sơ có vị trí/lời trả lời rõ; không tự cấp chứng nhận V0.

## Đóng gói hồ sơ để người chấm truy vết

Trang đầu hồ sơ ghi tên đề tài, thành viên/MSSV, GVHD, kỳ học, ngày, bản cam kết/metric, SHA nộp, URL môi trường và chỉ mục evidence. Mỗi mục tiêu/AC trỏ tới code/test/UAT; mỗi report đo có SHA, tool/version/config/ngày và raw artifact. Tên người thật chỉ xuất hiện trong bản quyền truy cập phù hợp; người tham gia nghiên cứu trong bản đánh giá dùng mã ẩn danh theo rubric.

Kiểm tra đủ 12 nhóm ở COMPLIANCE: phiếu/phân công; sổ tuần; cam kết; repo/quyền/lịch sử; AI log; SRS/SDD; static/secret/convention; test/coverage/defects; CI/deploy; user experiment; similarity/references; thành tích TC6. Mục TC6 chưa có phải ghi rõ, không chèn giấy chứng nhận mẫu như bằng chứng thật.

Trước nộp, nhờ người tiếp nhận xác nhận mở repo và build từ checkout mới, mở artifact và URL. Kiểm tra G1–G10 theo dữ liệu thật trước khi tự đối chiếu mức. Không tự công bố điểm tổng; hội đồng quyết định theo rubric, nguyên tắc thiếu minh chứng không M4 trở lên và quy tắc chặn điểm.
