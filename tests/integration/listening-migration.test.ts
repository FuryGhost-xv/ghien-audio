import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { AUDIO_KEY, CHAPTER, DRAFT, DRAFT_KEY, NOVEL, createDatabase, novelData, seedChapter } from '../support/storage';

it('preserves historical completions and counts published chapters individually after migration', () => {
  const { sql, close } = createDatabase(17);
  try {
    sql.prepare('INSERT INTO novels(id,data) VALUES(?,?)').run(NOVEL, JSON.stringify(novelData()));
    seedChapter(sql);
    const second = crypto.randomUUID();
    seedChapter(sql, second, NOVEL, 'PUBLISHED', AUDIO_KEY, 2);
    seedChapter(sql, DRAFT, NOVEL, 'DRAFT', DRAFT_KEY, 3);
    const completedAt = '2026-12-14T00:00:00.000Z';
    const insert = sql.prepare('INSERT INTO listening_completions(listener,chapter_id,completed_at) VALUES(?,?,?)');
    for (const chapter of [CHAPTER, second, DRAFT]) insert.run('existing-listener', chapter, completedAt);
    sql.prepare("UPDATE novels SET data=json_set(data,'$.listeningCount',1,'$.followers',7) WHERE id=?").run(NOVEL);

    sql.exec(readFileSync(new URL('../../drizzle/0018_listening_playbacks.sql', import.meta.url), 'utf8'));

    const records = sql.prepare('SELECT chapter_id,completed_at,playback_id FROM listening_completions').all();
    expect(records).toHaveLength(3);
    expect(records.map(record => record.chapter_id)).toEqual(expect.arrayContaining([CHAPTER, second, DRAFT]));
    expect(records.every(record => record.completed_at === completedAt && record.playback_id === '')).toBe(true);
    const novel = sql.prepare('SELECT data FROM novels WHERE id=?').get(NOVEL);
    expect(JSON.parse(String(novel?.data))).toMatchObject({ listeningCount: 2, followers: 7 });
    expect(sql.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  } finally {
    close();
  }
});
