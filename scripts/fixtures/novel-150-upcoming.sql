-- Dữ liệu kiểm thử, chạy riêng với D1 cục bộ đã có schema.
INSERT OR IGNORE INTO novels (id, data, visible, revision)
VALUES (
  '8f034d17-114d-48bd-a9fd-1bcaf0000150',
  json_object(
    'id', '8f034d17-114d-48bd-a9fd-1bcaf0000150',
    'title', 'Truyện kiểm thử 150 chương',
    'author', 'Ghiền Audio',
    'sourceLanguage', 'vi',
    'description', 'Truyện mẫu để kiểm tra danh sách và nhóm chương. Các chương chưa có audio.',
    'genres', json_array(),
    'tags', json_array('kiểm thử'),
    'status', 'ONGOING',
    'audioReleaseStatus', 'UPCOMING',
    'chapterCount', 150,
    'audioChapterCount', 0,
    'totalDurationSeconds', 0,
    'listeningCount', 0,
    'followers', 0,
    'updatedAt', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  ),
  1,
  1
);

WITH RECURSIVE chapter_numbers(number) AS (
  VALUES (1)
  UNION ALL
  SELECT number + 1 FROM chapter_numbers WHERE number < 150
), placeholders AS (
  SELECT number, printf('8f034d17-114d-48bd-a9fd-%012d', number) AS id
  FROM chapter_numbers
)
INSERT OR IGNORE INTO chapters (id, novel_id, data, audio_key, managed_by, revision)
SELECT
  placeholders.id,
  novels.id,
  json_object(
    'id', placeholders.id,
    'novelId', novels.id,
    'number', placeholders.number,
    'title', 'Chương ' || placeholders.number,
    'status', 'UPCOMING',
    'durationSeconds', 0,
    'publishedAt', NULL
  ),
  '',
  'cloud',
  1
FROM placeholders
CROSS JOIN novels
WHERE novels.id = '8f034d17-114d-48bd-a9fd-1bcaf0000150'
  AND json_extract(novels.data, '$.title') = 'Truyện kiểm thử 150 chương';
