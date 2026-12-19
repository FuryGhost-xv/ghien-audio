import { afterEach, beforeEach, expect, it } from 'vitest';
import { handleApiRequest } from '../../server/api';
import type { AuditPage } from '../../features/admin/audit-types';
import { CHAPTER, NOVEL, USER_A, USER_B, createBucket, createDatabase, seedChapter, seedNovel, seedUser, signIn } from '../support/storage';
import { request, runtime } from '../support/runtime';

let store: ReturnType<typeof createDatabase>;
const send = (...args: Parameters<typeof request>) => handleApiRequest(request(...args));
const audit = async (filter = '') => (await (await send('admin/audit?' + filter)).json()) as AuditPage;

beforeEach(() => {
  store = createDatabase();
  Object.assign(runtime.env, { DB: store.db, BUCKET: createBucket().bucket });
  runtime.cookies.clear();
  seedUser(store.sql, USER_A, 'ADMIN');
  seedUser(store.sql, USER_B, 'CONTRIBUTOR');
  seedNovel(store.sql);
  seedChapter(store.sql);
});
afterEach(() => store.close());

it('restricts the audit to administrators and prevents caching', async () => {
  expect((await send('admin/audit')).status).toBe(401);
  signIn(store.sql, USER_B);
  expect((await send('admin/audit')).status).toBe(403);
  signIn(store.sql, USER_A);
  const response = await send('admin/audit');
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('private, no-store');
  expect(await response.json()).toEqual({ items: [], page: 1, pages: 1, total: 0 });
});

it('paginates legacy rows and applies date, object, action and text filters together', async () => {
  signIn(store.sql);
  const insert = store.sql.prepare('INSERT INTO admin_audit(id,actor,action,target,details,created_at) VALUES(?,?,?,?,?,?)');
  for (let i = 0; i < 26; i++) {
    insert.run(String(i).padStart(2, '0'), USER_A, 'novel.save', NOVEL,
      JSON.stringify({ before: { title: 'Tên cũ' }, after: { title: 'Tên mới' } }), '2026-12-13T17:00:00.000Z');
  }
  insert.run('old', USER_A, 'novel.save', NOVEL, 'legacy details', '2026-12-13T16:59:59.999Z');
  insert.run('next', USER_A, 'novel.save', NOVEL, '{}', '2026-12-14T17:00:00.000Z');
  insert.run('contact', 'publisher', 'contact.save', 'contact_links', '{"phone":"0123456789"}', '2026-12-14T00:00:00.000Z');
  const filter = new URLSearchParams({ date: '2026-12-14', q: 'Tên mới', object: 'novel', action: 'novel.save' });
  const first = await audit(filter.toString());
  expect(first).toMatchObject({ total: 26, page: 1, pages: 2 });
  expect(first.items).toHaveLength(25);
  expect(first.items[0]).toMatchObject({ id: '25', actor: 'Người kiểm thử', reference: 'Tên mới', ip: null,
    changes: [{ label: 'Tên', before: 'Tên cũ', after: 'Tên mới' }] });
  filter.set('page', '3');
  expect(await audit(filter.toString())).toMatchObject({ page: 2, items: [{ id: '00' }] });
  expect((await audit('date=2026-12-13')).items).toMatchObject([{ id: 'old', changes: [] }]);
  expect((await audit('object=settings')).items).toMatchObject([{ id: 'contact', actor: 'Hệ thống đồng bộ' }]);
  expect((await send('admin/audit?date=2026-02-31')).status).toBe(400);
});

it('records actor and valid IP after a successful update and leaves failed updates out of the log', async () => {
  signIn(store.sql);
  const change = { id: USER_B, expectedRole: 'CONTRIBUTOR', role: 'LISTENER' };
  const extra = { 'cf-connecting-ip': '2001:db8::42', 'x-forwarded-for': '198.51.100.10' };
  expect((await send('admin/users', 'POST', change, extra)).status).toBe(200);
  store.sql.prepare('UPDATE users SET name=? WHERE id=?').run('Tên đổi sau thao tác', USER_A);
  expect((await send('admin/users', 'POST', change, extra)).status).toBe(200);
  expect((await audit('q=2001%3Adb8%3A%3A42')).items).toMatchObject([{
    actor: 'Người kiểm thử', ip: '2001:db8::42', object: 'account', targetId: USER_B,
    changes: [{ label: 'Vai trò', before: 'Cộng tác viên', after: 'Thành viên' }],
  }]);
  expect((await audit('q=198.51.100.10')).total).toBe(0);
  expect((await send('admin/users', 'POST', { ...change, expectedRole: 'LISTENER', role: 'CONTRIBUTOR' },
    { 'cf-connecting-ip': 'invalid', 'x-forwarded-for': '198.51.100.10' })).status).toBe(200);
  const all = await audit();
  expect(all.total).toBe(2);
  expect(all.items.find(item => item.changes[0].after === 'Cộng tác viên')?.ip).toBeNull();
});

it('references the correct chapter when an administrator resolves a report', async () => {
  signIn(store.sql);
  store.sql.prepare('INSERT INTO chapter_reports(chapter_id,slot,reporter_id,reason,details,created_at) VALUES(?,1,?,?,?,?)')
    .run(CHAPTER, USER_B, 'NO_SOUND', 'Không nghe được', new Date().toISOString());
  expect((await send('admin/chapter-reports', 'POST', { chapterId: CHAPTER, slot: 1, resolved: true })).status).toBe(200);
  expect((await audit('object=report')).items).toMatchObject([{
    action: 'Xử lý báo lỗi', reference: 'Đường đến bình minh / Chương 1 · Chương kiểm thử 1', targetId: CHAPTER, novelId: NOVEL,
    changes: [{ label: 'Đã xử lý', after: 'Có' }, { label: 'Vị trí báo lỗi', after: '1' }],
  }]);
});
