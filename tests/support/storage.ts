import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { digest, runtime } from './runtime';

export const NOVEL = '10000000-0000-4000-8000-000000000001';
export const OTHER_NOVEL = '10000000-0000-4000-8000-000000000002';
export const CHAPTER = '20000000-0000-4000-8000-000000000001';
export const DRAFT = '20000000-0000-4000-8000-000000000002';
export const USER_A = '30000000-0000-4000-8000-000000000001';
export const USER_B = '30000000-0000-4000-8000-000000000002';
export const AUDIO_KEY = `${NOVEL}/${CHAPTER}/${'a'.repeat(64)}.mp3`;
export const DRAFT_KEY = `${NOVEL}/${DRAFT}/${'b'.repeat(64)}.mp3`;
export function novelData(id = NOVEL, title = 'Đường đến bình minh') {
  return { id, title, author: 'Tác giả kiểm thử', alternativeTitle: null, sourceLanguage: 'vi', description: 'Dữ liệu chỉ dùng trong kiểm thử local.', genres: ['Tiên hiệp'], tags: ['kiểm thử'], status: 'ONGOING', chapterCount: 1, totalDurationSeconds: 120, listeningCount: 0, followers: 0, updatedAt: '2026-01-01T00:00:00.000Z' };
}
export function createDatabase(throughMigration = Infinity) {
  const sql = new DatabaseSync(':memory:'); sql.exec('PRAGMA foreign_keys=ON');
  const directory = fileURLToPath(new URL('../../drizzle/', import.meta.url));
  for (const file of readdirSync(directory).filter(file => file.endsWith('.sql') && !file.includes('_seed_')).sort()) {
    if (Number(file.slice(0, 4)) <= throughMigration) sql.exec(readFileSync(directory + '/' + file, 'utf8'));
  }
  // Ordinary tests own their catalog fixtures; dedicated backfill tests remove this marker.
  sql.prepare("INSERT INTO site_settings(key,value,revision,updated_at) VALUES('night_library_database_v1','{}',1,'2026-12-08T00:00:00Z')").run();
  class Statement {
    constructor(readonly query: string, readonly args: SQLInputValue[] = []) {}
    bind(...args: SQLInputValue[]) { return new Statement(this.query, args); }
    async first() { return sql.prepare(this.query).get(...this.args) || null; }
    async all() { return { results: sql.prepare(this.query).all(...this.args) }; }
    execute() {
      const statement = sql.prepare(this.query);
      if (statement.columns().length) { const results = statement.all(...this.args); return { results, success: true, meta: { changes: /^(INSERT|UPDATE|DELETE)/i.test(this.query.trim()) ? results.length : 0 } }; }
      const result = statement.run(...this.args); return { results: [], success: true, meta: { changes: Number(result.changes) } };
    }
    async run() { return this.execute(); }
  }
  const db = { prepare: (query: string) => new Statement(query), batch: async (statements: Statement[]) => {
    sql.exec('BEGIN'); try { const result = statements.map(statement => statement.execute()); sql.exec('COMMIT'); return result; } catch (error) { sql.exec('ROLLBACK'); throw error; }
  } } as unknown as D1Database;
  return { sql, db, close: () => sql.close() };
}
export function seedNovel(sql: DatabaseSync, id = NOVEL, visible = 1, title?: string) {
  sql.prepare("INSERT INTO novels(id,data,visible,revision) VALUES(?,?,?,1)").run(id, JSON.stringify(novelData(id, title)), visible);
}
export function seedChapter(sql: DatabaseSync, chapterId = CHAPTER, novelId = NOVEL, status = 'PUBLISHED', key = AUDIO_KEY, number = 1) {
  sql.prepare("INSERT INTO chapters(id,novel_id,data,audio_key) VALUES(?,?,?,?)").run(chapterId, novelId, JSON.stringify({ id: chapterId, novelId, number, title: 'Chương kiểm thử ' + number, status, durationSeconds: 120, publishedAt: status === 'PUBLISHED' ? '2026-01-01T00:00:00.000Z' : null }), key);
}
export function seedUser(sql: DatabaseSync, id = USER_A, role = 'LISTENER', passwordHash = 'invalid-fixture-hash') {
  sql.prepare("INSERT INTO users(id,email,name,password_hash,created_at,role) VALUES(?,?,?,?,?,?)").run(id, id === USER_A ? 'a@example.invalid' : 'b@example.invalid', 'Người kiểm thử', passwordHash, new Date().toISOString(), role);
}
export function signIn(sql: DatabaseSync, id = USER_A) {
  const token = (id === USER_A ? '1' : '2').repeat(64);
  sql.prepare("INSERT OR REPLACE INTO auth_state(kind,key,user_id,expires_at) VALUES('SESSION',?,?,?)").run(digest(token), id, new Date(Date.now() + 3600000).toISOString());
  runtime.cookies.set('ghien_session', token); return token;
}
type StoredObject = { bytes: Uint8Array; customMetadata?: Record<string, string>; httpMetadata?: Record<string, string> };
export function createBucket() {
  const objects = new Map<string, StoredObject>();
  const bucket = {
    async put(key: string, value: Uint8Array | ReadableStream<Uint8Array>, metadata?: Omit<StoredObject, 'bytes'>) {
      const bytes = value instanceof Uint8Array ? value : new Uint8Array(await new Response(value).arrayBuffer());
      objects.set(key, { bytes, ...metadata }); return null;
    },
    async delete(key: string) { objects.delete(key); },
    async head(key: string) { const value = objects.get(key); return value ? { size: value.bytes.length, httpEtag: '"qa-etag"', ...value } : null; },
    async get(key: string, options?: { range?: Headers }) {
      const value = objects.get(key); if (!value) return null;
      const match = options?.range?.get('range')?.match(/^bytes=(\d+)-(\d+)$/);
      const range = match ? { offset: Number(match[1]), length: Number(match[2]) - Number(match[1]) + 1 } : undefined;
      const bytes = range ? value.bytes.slice(range.offset, range.offset + range.length) : value.bytes;
      return { size: value.bytes.length, httpEtag: '"qa-etag"', ...value, body: new Blob([bytes as BlobPart]).stream(), range, json: async () => JSON.parse(new TextDecoder().decode(value.bytes)) };
    },
  } as unknown as R2Bucket;
  return { bucket, objects };
}
