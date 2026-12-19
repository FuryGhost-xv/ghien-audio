const marker = 'night_library_database_v1';
const novelId = '8f034d17-114d-48bd-a9fd-1bcaf0000150';

// One-time data backfill, separate from schema migrations and public rendering.
export async function backfillNightLibrary(db: D1Database): Promise<void> {
  if (await db.prepare('SELECT key FROM site_settings WHERE key=?').bind(marker).first()) return;
  const novel = {
    id: novelId,
    title: 'Thư Viện Sau Nửa Đêm',
    author: 'Ghiền Audio',
    sourceLanguage: 'vi',
    coverUrl: '/covers/samples/thu-vien-sau-nua-dem.webp',
    backgroundUrl: null,
    description: 'Mỗi đêm, một cuốn sách vô danh xuất hiện trên bục đọc của thư viện cổ. Khi mở nó, người thủ thư trẻ tìm thấy những ký ức đã biến mất khỏi cả thành phố.',
    genres: [],
    tags: [],
    status: 'ONGOING',
    audioReleaseStatus: 'UPCOMING',
    chapterCount: 150,
    audioChapterCount: 0,
    totalDurationSeconds: 0,
    listeningCount: 0,
    followers: 0,
    updatedAt: '2026-11-08T08:12:45.655Z',
  };
  // D1 batches are atomic. Guard every insert so concurrent initialization is also a no-op.
  // An unexpected ID/number collision rolls back the batch instead of overwriting data.
  await db.batch([
    db.prepare(`INSERT INTO novels(id,data,visible,revision)
      SELECT ?,?,1,1 WHERE NOT EXISTS(SELECT 1 FROM site_settings WHERE key=?)`)
      .bind(novelId, JSON.stringify(novel), marker),
    db.prepare(`WITH RECURSIVE numbers(n) AS (
        VALUES(1) UNION ALL SELECT n+1 FROM numbers WHERE n<150
      )
      INSERT INTO chapters(id,novel_id,data,audio_key,managed_by,revision)
      SELECT printf('8f034d17-114d-48bd-a9fd-%012d',n),?,
        json_object('id',printf('8f034d17-114d-48bd-a9fd-%012d',n),
          'novelId',?,'number',n,'title','Chương '||n,
          'status','UPCOMING','durationSeconds',0,'publishedAt',NULL),
        '','cloud',1 FROM numbers
      WHERE NOT EXISTS(SELECT 1 FROM site_settings WHERE key=?)`)
      .bind(novelId, novelId, marker),
    db.prepare('INSERT OR IGNORE INTO site_settings(key,value,revision,updated_at) VALUES(?,?,1,?)')
      .bind(marker, JSON.stringify({ novelId, chapters: 150 }), new Date().toISOString()),
  ]);
}
