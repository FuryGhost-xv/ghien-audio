import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleApiRequest } from '../../server/api';
import { createBucket, createDatabase, seedUser, signIn, USER_A, USER_B } from '../support/storage';
import { request, runtime } from '../support/runtime';

let store: ReturnType<typeof createDatabase>;
const path = 'admin/contact';
const empty = { phone: '', zaloUrl: '' };
const config = { phone: '0901234567', zaloUrl: 'https://zalo.me/0901234567' };
const save = (value: unknown = { config, revision: 0 }) => handleApiRequest(request(path, 'POST', value));
const savedRow = () => store.sql.prepare("SELECT value,revision FROM site_settings WHERE key='contact_links'").get();
const auditCount = () => store.sql.prepare("SELECT COUNT(*) n FROM admin_audit WHERE action='contact.save'").get()?.n;

beforeEach(() => {
  store = createDatabase();
  Object.assign(runtime.env, { DB: store.db, BUCKET: createBucket().bucket });
  seedUser(store.sql, USER_A, 'ADMIN');
  seedUser(store.sql, USER_B);
  signIn(store.sql);
});
afterEach(() => store.close());

describe('Contact settings: public reading and administrator-only edits', () => {
  it('returns empty settings before configuration without creating database rows', async () => {
    const admin = await handleApiRequest(request(path));
    expect(admin.status).toBe(200);
    expect(admin.headers.get('cache-control')).toBe('private, no-store');
    expect(await admin.json()).toEqual({ config: empty, revision: 0 });
    runtime.cookies.clear();
    const publicResponse = await handleApiRequest(request('contact'));
    expect(publicResponse.status).toBe(200);
    expect(await publicResponse.json()).toEqual({ config: empty });
    expect(savedRow()).toBeUndefined();
    expect(auditCount()).toBe(0);
  });

  it('rejects guests, listeners, cross-origin writes and writes to the public endpoint', async () => {
    runtime.cookies.clear();
    expect((await handleApiRequest(request(path))).status).toBe(401);
    expect((await save()).status).toBe(401);
    signIn(store.sql, USER_B);
    expect((await handleApiRequest(request(path))).status).toBe(403);
    expect((await save()).status).toBe(403);
    signIn(store.sql);
    const csrfHeaders: Record<string, string>[] = [{ origin: 'https://evil.invalid' }, { 'sec-fetch-site': 'cross-site' }];
    for (const headers of csrfHeaders) {
      expect((await handleApiRequest(request(path, 'POST', { config, revision: 0 }, headers))).status).toBe(403);
    }
    const noOrigin = request(path, 'POST', { config, revision: 0 });
    noOrigin.headers.delete('origin');
    expect((await handleApiRequest(noOrigin)).status).toBe(403);
    expect((await handleApiRequest(request('contact', 'POST', { config, revision: 0 }))).ok).toBe(false);
    expect((await handleApiRequest(request(path, 'PUT', { config, revision: 0 }))).status).toBe(405);
    expect(savedRow()).toBeUndefined();
    expect(auditCount()).toBe(0);
  });

  it('normalizes a phone, publishes only contact fields and allows clearing either button', async () => {
    const response = await save({ config: { phone: ' +84 (901) 234-567 ', zaloUrl: config.zaloUrl }, revision: 0 });
    expect(response.status).toBe(200);
    const normalized = { ...config, phone: '+84901234567' };
    expect(await response.json()).toMatchObject({ config: normalized, revision: 1 });
    expect(savedRow()).toEqual({ value: JSON.stringify(normalized), revision: 1 });
    expect(store.sql.prepare("SELECT actor,action,target FROM admin_audit WHERE action='contact.save'").get())
      .toEqual({ actor: USER_A, action: 'contact.save', target: 'contact_links' });
    runtime.cookies.clear();
    expect(await (await handleApiRequest(request('contact'))).json()).toEqual({ config: normalized });
    signIn(store.sql);
    const phoneOnly = { phone: normalized.phone, zaloUrl: '' };
    expect((await save({ config: phoneOnly, revision: 1 })).status).toBe(200);
    expect(await (await handleApiRequest(request('contact'))).json()).toEqual({ config: phoneOnly });
    expect((await save({ config: empty, revision: 2 })).status).toBe(200);
    expect(await (await handleApiRequest(request('contact'))).json()).toEqual({ config: empty });
    expect(auditCount()).toBe(3);
  });

  it('accepts web links outside zalo.me and preserves the pasted destination', async () => {
    const links = ['https://zaloapp.com/qr/p/example', 'https://example.invalid/', 'http://example.invalid/contact', 'https://example.invalid:8443/path?source=web#contact'];
    for (const [revision, link] of links.entries()) {
      const response = await save({ config: { ...config, zaloUrl: ` ${link} ` }, revision });
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ config: { ...config, zaloUrl: link }, revision: revision + 1 });
      expect(await (await handleApiRequest(request('contact'))).json()).toEqual({ config: { ...config, zaloUrl: link } });
    }
  });

  it('rejects invalid phone/URLs, forged extra fields and malformed revisions before writing', async () => {
    const invalid = [
      ...['javascript:alert(1)', 'data:text/html,test', 'file:///tmp/test', '/contact', 'not a link', 'https:example.invalid/contact', 'https:/example.invalid/contact', 'https://user:password@example.invalid/', 'https://zalo.me/' + 'a'.repeat(501)]
        .map(zaloUrl => ({ config: { ...config, zaloUrl }, revision: 0 })),
      ...['123', '0901234567;ext=1', '1'.repeat(16), ' '.repeat(41)]
        .map(phone => ({ config: { ...config, phone }, revision: 0 })),
      { config: { ...config, role: 'ADMIN' }, revision: 0 },
      { config, revision: 0, actor: USER_B },
      { config, revision: -1 }, { config, revision: 0.5 }, { config, revision: '0' },
    ];
    for (const value of invalid) expect((await save(value)).status, JSON.stringify(value)).toBe(400);
    expect(savedRow()).toBeUndefined();
    expect(auditCount()).toBe(0);
  });

  it('accepts one competing save and rejects stale revisions without a second audit', async () => {
    const results = await Promise.all([save(), save({ config: { ...config, zaloUrl: 'https://www.zalo.me/0901234567' }, revision: 0 })]);
    expect(results.map(result => result.status).sort()).toEqual([200, 409]);
    const before = savedRow();
    expect(before?.revision).toBe(1);
    expect((await save({ config: empty, revision: 0 })).status).toBe(409);
    expect(savedRow()).toEqual(before);
    expect(auditCount()).toBe(1);
  });

  it('rolls back the settings write when its audit insert fails', async () => {
    expect((await save()).status).toBe(200);
    const before = savedRow();
    store.sql.exec("CREATE TRIGGER reject_contact_audit BEFORE INSERT ON admin_audit WHEN NEW.action='contact.save' BEGIN SELECT RAISE(ABORT,'QA audit unavailable'); END");
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await save({ config: empty, revision: 1 });
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('QA audit unavailable');
    expect(savedRow()).toEqual(before);
    expect(auditCount()).toBe(1);
  });
});
