import { backfillNightLibrary } from './backfill-night-library';
import { novelListeningCountSql } from '../features/listening/server/listening-completions';

const marker = 'compact_database_v1';
const readiness = new WeakSet<D1Database>();


// Copy application records separately from schema migrations. No raw tokens leave D1.
// Up to 500 records per source per batch; unfinished copies resume on the next request.
export async function ensureCompactData(db: D1Database): Promise<void> {
 if (readiness.has(db)) return;
 await initializeCompactData(db);
 await backfillNightLibrary(db);
 readiness.add(db);
}
async function initializeCompactData(db:D1Database) {
 if(await db.prepare('SELECT key FROM site_settings WHERE key=?').bind(marker).first())return;
 if(!await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='user_sessions'").first()){
  await db.prepare('INSERT OR IGNORE INTO site_settings(key,value,revision,updated_at) VALUES(?,?,1,?)').bind(marker,JSON.stringify({version:1,progressStorage:'device',completionStorage:'cloud'}),new Date().toISOString()).run();return;
 }
 // This branch runs on the legacy schema where collection_items is the original membership table.
 const sources = [
  {name:'sessions',copy:"INSERT OR IGNORE INTO auth_state(kind,key,user_id,expires_at) SELECT 'SESSION',token_hash,user_id,expires_at FROM user_sessions s WHERE NOT EXISTS(SELECT 1 FROM auth_state a WHERE a.kind='SESSION' AND a.key=s.token_hash) LIMIT 500",pending:"SELECT COUNT(*) AS n FROM user_sessions s WHERE NOT EXISTS(SELECT 1 FROM auth_state a WHERE a.kind='SESSION' AND a.key=s.token_hash)"},
  {name:'resets',copy:"INSERT OR IGNORE INTO auth_state(kind,key,user_id,created_at,expires_at) SELECT 'RESET',token_hash,user_id,created_at,expires_at FROM password_reset_tokens s WHERE NOT EXISTS(SELECT 1 FROM auth_state a WHERE a.kind='RESET' AND a.key=s.token_hash) LIMIT 500",pending:"SELECT COUNT(*) AS n FROM password_reset_tokens s WHERE NOT EXISTS(SELECT 1 FROM auth_state a WHERE a.kind='RESET' AND a.key=s.token_hash)"},
  {name:'limits',copy:"INSERT OR IGNORE INTO auth_state(kind,key,count,expires_at) SELECT 'LIMIT',key,count,expires_at FROM auth_attempts s WHERE NOT EXISTS(SELECT 1 FROM auth_state a WHERE a.kind='LIMIT' AND a.key=s.key) LIMIT 500",pending:"SELECT COUNT(*) AS n FROM auth_attempts s WHERE NOT EXISTS(SELECT 1 FROM auth_state a WHERE a.kind='LIMIT' AND a.key=s.key)"},
  {name:'library',copy:"INSERT OR IGNORE INTO reader_items(id,listener,novel_id,kind) SELECT lower(hex(randomblob(16))),listener,novel_id,kind FROM library s WHERE NOT EXISTS(SELECT 1 FROM reader_items r WHERE r.listener=s.listener AND r.novel_id=s.novel_id AND r.kind=s.kind AND r.collection_id IS NULL) LIMIT 500",pending:"SELECT COUNT(*) AS n FROM library s WHERE NOT EXISTS(SELECT 1 FROM reader_items r WHERE r.listener=s.listener AND r.novel_id=s.novel_id AND r.kind=s.kind AND r.collection_id IS NULL)"},
  {name:'lists',copy:"INSERT OR IGNORE INTO reader_items(id,listener,novel_id,kind,collection_id) SELECT lower(hex(randomblob(16))),c.listener,i.novel_id,'collection',i.collection_id FROM collection_items i JOIN collections c ON c.id=i.collection_id WHERE NOT EXISTS(SELECT 1 FROM reader_items r WHERE r.collection_id=i.collection_id AND r.novel_id=i.novel_id) LIMIT 500",pending:"SELECT COUNT(*) AS n FROM collection_items i WHERE NOT EXISTS(SELECT 1 FROM reader_items r WHERE r.collection_id=i.collection_id AND r.novel_id=i.novel_id)"},
  {name:'completed',copy:"INSERT OR IGNORE INTO listening_completions(listener,chapter_id,completed_at) SELECT p.listener,p.chapter_id,p.updated_at FROM progress p JOIN chapters c ON c.id=p.chapter_id WHERE CAST(json_extract(c.data,'$.durationSeconds') AS REAL)>0 AND p.position>=CAST(json_extract(c.data,'$.durationSeconds') AS REAL)-0.25 AND NOT EXISTS(SELECT 1 FROM listening_completions x WHERE x.listener=p.listener AND x.chapter_id=p.chapter_id) LIMIT 500",pending:"SELECT COUNT(*) AS n FROM progress p JOIN chapters c ON c.id=p.chapter_id WHERE CAST(json_extract(c.data,'$.durationSeconds') AS REAL)>0 AND p.position>=CAST(json_extract(c.data,'$.durationSeconds') AS REAL)-0.25 AND NOT EXISTS(SELECT 1 FROM listening_completions x WHERE x.listener=p.listener AND x.chapter_id=p.chapter_id)"},
 ];
 for(let pass=0;pass<10;pass++) {
  await db.batch(sources.map(s=>db.prepare(s.copy)));
  const pending=await db.batch(sources.map(s=>db.prepare(s.pending)));
  if(pending.every(r=>Number((r.results[0] as {n:number})?.n)===0)) {
   await db.batch([
    db.prepare(`UPDATE novels SET data=json_set(data,'$.listeningCount',${novelListeningCountSql})`),
    db.prepare('INSERT OR IGNORE INTO site_settings(key,value,revision,updated_at) VALUES(?,?,1,?)').bind(marker,JSON.stringify({version:1,progressStorage:'device',completionStorage:'cloud'}),new Date().toISOString()),
   ]);
   return;
  }
 }
 throw new Error('Database copy is still in progress; the next request will resume it.');
}

export async function compactStorageSummary(db:D1Database) {
 const [rows, state, counts] = await db.batch([
  db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '%migration%' AND name NOT LIKE '_cf_%' ORDER BY name"),
  db.prepare('SELECT key FROM site_settings WHERE key=?').bind(marker),
  db.prepare("SELECT (SELECT COUNT(*) FROM users) users,(SELECT COUNT(*) FROM novels) novels,(SELECT COUNT(*) FROM chapters) chapters,(SELECT COUNT(*) FROM collections) collections,(SELECT COUNT(*) FROM collection_items WHERE kind='collection') listItems,(SELECT COUNT(*) FROM collection_items WHERE kind='favorite') favorites,(SELECT COUNT(*) FROM collection_items WHERE kind='follow') following,(SELECT COUNT(*) FROM listening_completions) completedChapters,(SELECT COUNT(*) FROM comments) comments"),
 ]);
 const tables = (rows.results as { name: string }[]).map(row => row.name);
 return {ready:state.results.length>0,tableCount:tables.length,tables,progressStorage:'account-and-device',completionStorage:'cloud',totals:counts.results[0]??null};
}
