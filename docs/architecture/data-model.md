# Data model

Tài liệu này mô tả thiết kế đích. SQL trong `packages/database/migrations` là nguồn sự thật về bảng đã triển khai. Không tạo toàn bộ bảng tương lai chỉ để đạt danh sách; các trường rút gọn trong slice đầu phải có migration path như dưới đây.

## Quy ước và invariants

UUID cho IDs, `timestamptz` UTC; source language là BCP-47 string có validation, ban đầu allowlist en/zh. Target vi là dữ liệu của translation, không tên bảng. Money dùng integer micro-units hoặc numeric và currency; không dùng float. Duration dùng ms trong audio, seconds trong playback có chuyển đổi tường minh. Binary nằm ngoài DB.

Unique `(novel_id, chapter_number)`, slug novel, `(chapter_id, version)`, `(chapter_id, generation_version, segment_index)` và job idempotency key. Không xóa novel/chapter đang có publication bằng cascade không kiểm soát. Published pointer phải tham chiếu file READY/QC approved đúng chapter/text revision. Updates từ editor dùng expected revision; worker commit dùng claim token và source revision.

## Nhóm MVP nền tảng

| Entity | Trường cốt lõi / quan hệ | Ràng buộc / chỉ mục |
|---|---|---|
| users | id, email, password_hash, role, disabled_at | email unique; bootstrap không có default password |
| sessions | id/token_hash, user_id, expires_at, revoked_at | token chỉ lưu hash; expiry index |
| novels | id, slug, title, alternative_titles, author, source_language, description, cover_url, status, default_voice_id, translation_style/rules, source_url, rights_status, license_type, attribution, rights_notes, takedown_status | public catalog index; rights gate trước publish |
| chapters | id, novel_id, chapter_number, title, production_status, current_text_version_id, published_audio_file_id, revision, published_at | novel/chapter unique; không trả text public |
| raw_chapters | id, chapter_id, source_text, source_hash, source_language, source_url, imported_by, created_at | bất biến khi được dùng dịch; chapter FK |
| chapter_versions | id, chapter_id, version, kind, text, text_hash, source_version_id, created_by, approved_by/at | kind RAW/TRANSLATED/EDITED/APPROVED; version unique |
| translations | id, chapter_id, raw_version_id, output_version_id, source_language, target_language, prompt_version_id, provider, model, notes | provenance đầy đủ, không overwrite lịch sử |
| prompts | id, key, description, active_version_id | key unique; loại prompt language-aware |
| prompt_versions | id, prompt_id, version, body, variables_schema, checksum, created_by/at | immutable; rollback đổi active pointer |
| voices | id, name, provider, provider_voice_id, language, description, sample_audio_url, default_speed, enabled, metadata | provider+provider_voice_id unique; voice ID đến từ config/library |
| pronunciation_rules | id, novel_id nullable, display_text, spoken_text, language, whole_word, case_sensitive, priority, enabled, revision, notes | novel override global; rule revision tác động hashes |
| audio_segments | id, chapter_id nullable, standalone_project_id nullable, segment_index, source_text, tts_text, text_hash, settings_hash, voice_id, provider, generation_version, audio_path, duration_ms, status | ownership đúng một project; index generation/status; version/hash cache |
| audio_files | id, chapter_id nullable, version, object_key, mime, bytes, checksum, duration_ms, loudness, text_version_id, qc_status, qc_by/at, publication_status | unique key; staging/private cho chưa publish |
| jobs | id, type, payload, idempotency_key, status, priority, run_after, attempts, max_attempts, worker_id, lease_expires_at, heartbeat_at, claim_token, progress, cancel_requested_at, error_code, created/updated_at | partial index cho eligible jobs; unique idempotency |
| job_logs | id, job_id, level, event, safe_metadata, created_at | job/time index; retention |
| audit_logs | id, actor_id, action, entity_type, entity_id, previous_revision, next_revision, safe_metadata, created_at | append-only trong application; không log secrets/text đầy đủ |
| playback_progress | id, user_id nullable, anonymous_id nullable, novel_id, chapter_id, position_seconds, duration_seconds, updated_at | đúng một owner; owner+chapter unique; duration authoritative |

Slice nhỏ có thể lưu raw/current translation trên chapters trước khi đưa immutable snapshots vào bảng riêng. Chỉ được publish production nếu hash/version cho phép chứng minh audio ứng với text đã duyệt; migrations tách bảng cần backfill provenance và giữ IDs.

## Nhóm mở rộng có định hướng

| Entity yêu cầu | Thời điểm / cách bổ sung |
|---|---|
| roles, permissions, role_permissions, user_roles | Sau single-admin, migrate role enum sang FK; ADMIN/EDITOR/USER vẫn giữ nghĩa |
| categories, novel_categories, tags, novel_tags | Catalog/search; nếu ban đầu arrays thì backfill join tables và unique normalized name |
| novel_entities | Memory unified: novel_id, source_language, source_text, normalized_source, vietnamese_text, romanization, entity_type, aliases, description, translation_rule, pronunciation, confidence, first_chapter, last_chapter |
| glossary_terms | novel_id, source/target language, source/translated term, aliases, rule, priority, revision, approved_by |
| chapter_entities | chapter_id/entity_id, source span/occurrence metadata, confidence; unique link |
| chapter_summaries | chapter_version_id, summary, prompt_version_id, model, token estimate; only approved relevant versions |
| prompt_variables | prompt_id, name, type, required, description; schema có thể nằm JSONB ở MVP |
| translation_jobs | job_id, chapter_id, raw_version_id, output_version_id, routing metadata; 1:1 extension của jobs |
| tts_jobs | job_id, chapter/standalone project, voice/settings, generation_version, segment IDs; 1:1 extension |
| tts_projects | id, title, text_version, voice_id, settings, created_by; Text → Voice không ép tạo novel giả |
| segment_pronunciation_rules | segment_id, rule_id, rule_revision, matched_text; tìm segment cần stale khi sửa rule |
| listening_history | owner identity, novel/chapter/audio version, start/stop, listened_seconds; retention, không thu fingerprint |
| follows, favorites | owner+novel unique; server auth sau, local owner trước; merge chống duplicate |
| ratings | user+novel unique, score có CHECK; chỉ bật UI khi đủ abuse control |
| provider_cost_logs | job/chapter/novel/provider/model, estimated/actual units, cost, currency, duration, status; local cost 0 API không có nghĩa điện 0 |
| provider_budget_reservations | atomic per provider/day/month; reserve trước request, reconcile sau; enforce concurrency |

## Quan hệ chính

```mermaid
erDiagram
  NOVELS ||--o{ CHAPTERS : contains
  NOVELS ||--o{ NOVEL_ENTITIES : remembers
  NOVELS ||--o{ GLOSSARY_TERMS : constrains
  CHAPTERS ||--o{ CHAPTER_VERSIONS : versions
  CHAPTERS ||--o{ AUDIO_SEGMENTS : produces
  CHAPTERS ||--o{ AUDIO_FILES : publishes
  VOICES ||--o{ AUDIO_SEGMENTS : narrates
  PROMPTS ||--o{ PROMPT_VERSIONS : versions
  JOBS ||--o{ JOB_LOGS : records
  CHAPTERS ||--o{ PLAYBACK_PROGRESS : resumed_by
  USERS ||--o{ SESSIONS : authenticates
```

## Search và public projections

PostgreSQL FTS `simple` cho title/aliases/author/categories/tags, `unaccent` nếu extension được hỗ trợ; ngôn ngữ Việt cần thử accent/no-accent bằng dữ liệu thực. `pg_trgm` chỉ thêm khi fuzzy search cần thiết. GIN index trên search vector, chỉ query novels có ít nhất một published chapter và không takedown. API public dùng projection allowlist, không `SELECT *` để raw/source/internal notes không lọt ra ngoài.

## Anonymous → account

Owner anonymous dùng random ID có cookie/session an toàn, không dùng IP hay fingerprint. Bản localStorage chỉ chứa tiến độ/catalog IDs, không source text hoặc secrets. Khi có user auth, merge dựa trên updated_at đáng tin cậy và audio version; không mặc định lấy position lớn nhất vì người dùng có thể tua lại. Người dùng có quyền reset/clear history; tài liệu phải nói anonymous không đồng bộ xuyên thiết bị. Server progress cần cùng contract và owner authorization.

## Backup, retention và migrations

Migration SQL tuần tự, checksum, transaction khi được hỗ trợ, advisory lock khi chạy. Schema change theo expand → backfill → switch → contract, không drop cột dữ liệu trước khi release mới ổn. Backup metadata và original text mã hóa ngoài repository; storage backup/version retention được kiểm tra riêng. Bài test restore phải lấy một novel/chapter cùng published audio pointer và xác minh checksum. Logs/cost/history có retention config; không giữ mọi token/output vô thời hạn.
