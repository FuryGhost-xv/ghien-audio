# Production pipeline

Trạng thái tài liệu: thiết kế nghiệm thu, chưa tự xác nhận model hoặc TTS runtime đã có trên máy.

## Luồng chuẩn

1. Admin đăng nhập và tạo novel với source_language en/zh, style, voice và thông tin quyền sử dụng.
2. Import text được phép sử dụng. Validate kích thước/ngôn ngữ, normalize Unicode/line endings, lưu raw immutable/hash.
3. Enqueue translation theo chapter/source revision/prompt version; worker nhận claim có lease.
4. Worker lấy context hữu hạn và prompt tương ứng ngôn ngữ, gọi local LLM, validate response, lưu translation version và provenance.
5. Editor xem source/bản dịch, sửa final text, kiểm tra term/xưng hô, approve đúng revision.
6. Studio chọn voice/settings, tạo preview ngắn, áp pronunciation, chia segment và lưu hashes.
7. Worker tạo WAV từng segment; cache segment chưa đổi, chỉ regenerate segment cần thiết.
8. FFmpeg ghép thứ tự đã xác minh, normalize/encode; ffprobe kiểm tra duration/codec/channels/bytes/checksum.
9. Upload staging sau khi metadata hợp lệ; admin nghe QC. Chỉ audio đã QC được chuyển sang READY_TO_PUBLISH.
10. Publish transaction kiểm tra rights, takedown, approved text revision và ready audio. Public truyện/chương chỉ xuất hiện sau commit.
11. Người nghe Play, chuyển route, tua, next; progress lưu và Continue Listening phục hồi đúng chapter/time.

## Translation policies

Prompt nằm ngoài service code, có version/checksum và variables_schema. Tối thiểu TRANSLATE_EN_TO_VI, TRANSLATE_ZH_TO_VI, TRANSLATION_REVIEW, STYLE_EDITOR, ENTITY_EXTRACTION, CHAPTER_SUMMARY, TTS_NORMALIZATION. Database lưu version đã chạy để đổi prompt không làm mất khả năng truy vết. MVP có thể seed assets vào DB; UI rollback đổi active version, không sửa lịch sử.

EN→VI áp dụng KEEP_PERSON_NAMES, TRANSLATE_LOCATION_NAMES, TRANSLATE_SKILL_NAMES, KEEP_ENGLISH_TERMS hoặc CUSTOM_GLOSSARY_RULES theo novel. Không tự Việt hóa tên nếu glossary giữ nguyên. ZH→VI nhận CHINESE_HANVIET, CHINESE_NATURAL_VIETNAMESE, CHINESE_XIANXIA, CHINESE_WUXIA hoặc CHINESE_MODERN. Entity như 林动→Lâm Động phải nằm trong glossary được duyệt; xử lý tên, địa danh, tông môn, cảnh giới, pháp bảo, chức danh và đại từ theo style.

Context order: current chapter → matching glossary/entities → previous summary → recent summaries đến token limit. Ghi IDs/revisions context, không gửi toàn novel. Long chapter chia theo đoạn/câu trong giới hạn context rồi ghép theo ordinal, không cắt mất câu cuối. Source text được coi là dữ liệu không tin cậy; prompt không trao quyền thực thi. JSON/structured output phải validate schema; lỗi format retry có giới hạn. Dịch máy không tự approve hoặc publish.

## TTS contract và cache

Local TTS nhận `text`, `voice`, `speed`, format WAV qua adapter HTTP. Endpoint/model/voice IDs đến từ env/library; adapter là contract tích hợp, không phải một model đã được cài. Runtime thực phải cung cấp voice tiếng Việt và quyền dùng phù hợp. Health check phải phân biệt unavailable, model missing, invalid audio, timeout và provider error.

Normalize numbers/abbreviations giữ dấu câu; pronunciation novel override global. Match whole_word dùng ranh giới Unicode, literal escaping và thứ tự priority/độ dài; không regex tùy ý từ người dùng. Thay thế trên source snapshot một lần để không cascade AI→ây ai→một rule khác ngoài ý muốn. Ghi rule IDs/revisions từng segment; sửa rule chỉ mark STALE các segment có match hoặc trước đó có thể match mới.

Cache key = SHA-256 của canonical JSON `{textHash, voiceId, provider, modelVersion, settings, pronunciationRevision, normalizationVersion}`. Segment có source_text và tts_text riêng. Generation version mới không ghi đè file của version cũ. Chỉ sửa Segment 003 thì giữ nguyên WAV của các segment khác, synthesize 003 rồi rebuild final. Preview là job/file riêng, không được nhầm với full chapter READY.

Text → Voice dùng standalone project/job và cùng segmentation, không tạo novel/chapter giả. Publish lên catalog chỉ có nghĩa với chapter; tool độc lập cho preview/download.

## Job reliability

Claim transaction chọn eligible row bằng SKIP LOCKED, tăng attempt và claim_token, đặt lease; commit ngay. Heartbeat chỉ update khi token còn đúng. Completion/transition/output insert cùng transaction và cùng token, không để worker lease cũ ghi kết quả. Timeout/reclaim tăng token; retry dùng backoff+jitter và max attempts. Các lỗi validation/rights/provider-disabled không retry vô hạn. Cancellation dừng giữa segment, abort HTTP/FFmpeg khi có thể, không publish result đến muộn.

No duplicate committed result là invariant. Có thể xảy ra provider request trùng sau mạng đứt hoặc crash; local cache, deterministic object key, checksum và idempotency key giảm chi phí, không hứa exactly-once execution. Upload thành công nhưng DB commit thất bại tạo orphan; reconciliation chỉ xóa object staging không còn tham chiếu sau grace period cấu hình. Không xóa final đang published.

Worker offline giữ QUEUED. Worker online lại reclaim stale và tiếp tục từ segment cache. Poll khi có việc; khi rỗng tăng backoff hoặc dừng phiên để bảo toàn free compute. Progress monotonic theo generation và không ghi mỗi token/audio frame vào DB.

## Audio processing và QC

FFmpeg chạy child process với argv, không nội suy shell từ text/title. Path chứa UUID dưới work directory đã resolve; timeout và limit process. Verify segment order và thống nhất sample rate/channels trước concat. Speech mặc định mono MP3 48 kbps; nghe đối chiếu 32/48/64 kbps trên cùng đoạn tiếng Việt. Loudness target là cấu hình editorial (đề xuất khởi điểm -19 LUFS mono, true peak -1.5 dBTP), cần đo/ nghe, không khẳng định mọi nền tảng yêu cầu cùng chuẩn. FFmpeg loudnorm có thể cần hai-pass cho kết quả có thể lặp; silent/zero-duration phải fail. Tham chiếu kỹ thuật: [FFmpeg loudnorm](https://ffmpeg.org/ffmpeg-filters.html#loudnorm), kiểm tra 2026-09-29.

Metadata QC tự động: WAV/MP3 parse được, duration > 0, segment count/order đúng, bytes/checksum hợp lệ, không thiếu đầu/cuối. Human QC nghe ít nhất đầu/nối đoạn/cuối và các từ khó; truyện đầu tiên nghe trọn chương. QC ký vào generation/text/settings version. Sửa input làm QC cũ không hợp lệ. Intermediate WAV chỉ dọn sau final QC, backup và retention window; log không lưu full copyrighted text.

## Publish và playback

Publish server-side kiểm tra chapter READY_TO_PUBLISH, audio version đúng text đã approved, rights hợp lệ và takedown NONE. Public projection không chứa raw/final text, prompts hoặc internal notes. Staging preview yêu cầu admin auth/signed URL ngắn hạn. Object version immutable; DB pointer đổi atomically khi republish. Rights takedown chặn delivery, purge CDN theo storage/CDN adapter.

Player lấy duration từ loadedmetadata, xử lý play() rejection, buffer/error và autoplay policy. Root provider sống qua Next client routes. Seek/next/autonext dùng published list; cuối truyện dừng sạch. Sleep timer dựa trên deadline monotonic phù hợp background tab và tạm dừng khi hết, không chỉ đếm interval ticks. Progress lấy audio version/chapter thực, clamp bounds, debounce, flush trên pause/navigation/pagehide và có offline fallback. Anonymous owner không cấp quyền đọc progress người khác.

## Nghiệm thu thực

Mỗi run ghi commit, migration version, model/provider version, voice, FFmpeg version, rights của sample, timestamp, input/output hashes, duration và test evidence. Cần chạy đủ cả en và zh; một bản dịch mock hoặc tone WAV fixture chỉ chứng minh orchestration, không chứng minh dịch/TTS tiếng Việt. Phải thử worker restart, duplicate enqueue, stale claim, text edit trong job, regenerate một segment, publish chưa QC bị từ chối, public text không lộ, route persistence và progress restore. Nếu thiếu DB/model/voice/license, ghi BLOCKED và bước setup cụ thể, không tick task 30.
