import assert from 'node:assert/strict';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const origin = 'https://ghien-audio-moi.merindatyolariwin48b.chatgpt.site';
const secret = 'a'.repeat(64);
const code = readFileSync(new URL('../integrations/apps-script/Code.gs', import.meta.url), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('../integrations/apps-script/appsscript.json', import.meta.url), 'utf8'));
assert.deepEqual(manifest.oauthScopes, ['https://www.googleapis.com/auth/script.send_mail']);

function fixture() {
  const properties = new Map();
  const state = { now: Date.now(), quota: 100, locked: false, failLock: false, failSend: false, sent: [] };
  const context = vm.createContext({
    Date: class extends Date { static now() { return state.now; } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: key => properties.get(key) || null, setProperty: (key, value) => properties.set(key, value) }) },
    Utilities: {
      getUuid: randomUUID, DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (_algorithm, text) => [...createHash('sha256').update(text).digest()],
      computeHmacSha256Signature: (text, key) => [...createHmac('sha256', key).update(text).digest()],
    },
    MailApp: { getRemainingDailyQuota: () => state.quota, sendEmail: message => { if (state.failSend) throw new Error('fake delivery failure'); state.sent.push(message); } },
    LockService: { getScriptLock: () => ({ tryLock: () => { state.locked = !state.failLock; return state.locked; }, hasLock: () => state.locked, releaseLock: () => { state.locked = false; } }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: text => ({ setMimeType: () => JSON.parse(text) }) },
  });
  vm.runInContext(code, context);
  function payload(overrides = {}) {
    const value = { timestamp: Math.floor(state.now / 1000), nonce: randomUUID(), email: 'recipient@example.invalid', link: origin + '/reset-password#token=' + 'b'.repeat(64), ...overrides };
    value.signature = createHmac('sha256', secret).update(JSON.stringify([value.timestamp, value.nonce, value.email, value.link])).digest('hex');
    return value;
  }
  return { properties, state, context, payload, post: value => context.doPost({ postData: { contents: JSON.stringify(value) } }) };
}

const setup = fixture();
assert.equal(setup.context.doGet().ready, false);
assert.throws(() => setup.context.initializeGateway(), /GHIEN_SITE_ORIGIN/);
setup.properties.set('GHIEN_SITE_ORIGIN', origin);
assert.equal(setup.context.initializeGateway().ready, true);
const generated = setup.properties.get('GHIEN_MAIL_SECRET');
assert.match(generated, /^[a-f0-9]{64}$/);
setup.context.initializeGateway();
assert.equal(setup.properties.get('GHIEN_MAIL_SECRET'), generated);
assert.equal(setup.state.sent.length, 0);
setup.properties.set('GHIEN_MAIL_SECRET', 'bad');
assert.equal(setup.context.doGet().ready, false);
assert.throws(() => setup.context.initializeGateway(), /GHIEN_MAIL_SECRET/);

const test = fixture();
test.properties.set('GHIEN_SITE_ORIGIN', origin);
test.properties.set('GHIEN_MAIL_SECRET', secret);
assert.equal(test.context.doGet().ready, true);
const good = test.payload();
assert.equal(test.post(good).ok, true);
assert.equal(test.state.sent.length, 1);
assert.equal(test.state.sent[0].to, good.email);
assert.equal(test.state.sent[0].body.includes(good.link), true);
assert.equal(test.post(good).ok, false);
assert.equal(test.state.sent.length, 1);
assert.equal(test.state.locked, false);

const badInputs = [
  test.payload({ timestamp: Math.floor(test.state.now / 1000) - 121 }),
  test.payload({ timestamp: Math.floor(test.state.now / 1000) + 121 }),
  test.payload({ timestamp: 'invalid' }),
  test.payload({ link: 'https://ghien-audio.daithien-long-tanlon.chatgpt.site/reset-password#token=' + 'b'.repeat(64) }),
  test.payload({ link: 'https://evil.invalid/reset-password#token=' + 'b'.repeat(64) }),
  test.payload({ link: origin + '/reset-password?token=' + 'b'.repeat(64) }),
  test.payload({ link: origin + '/reset-password#token=bad' }),
  test.payload({ email: 'a@example.invalid,b@example.invalid' }),
  test.payload({ email: 'a@example.invalid\nBcc:x@example.invalid' }),
  test.payload({ nonce: 'not-a-uuid' }),
  { ...test.payload(), signature: '0'.repeat(64) },
  { ...test.payload(), email: 'tampered@example.invalid' },
  { ...test.payload(), extra: true },
  null, [], {},
];
for (const input of badInputs) assert.equal(test.post(input).ok, false);
assert.equal(test.context.doPost().ok, false);
assert.equal(test.context.doPost({ postData: { contents: 'x'.repeat(4097) } }).ok, false);
assert.equal(test.context.doPost({ postData: { contents: '{broken' } }).ok, false);
assert.equal(test.state.sent.length, 1);
test.state.failLock = true;
assert.equal(test.post(test.payload()).ok, false);
assert.equal(test.state.sent.length, 1);
test.state.failLock = false;
test.state.quota = 10;
assert.equal(test.post(test.payload()).ok, false);
test.state.quota = 100;

for (let i = test.state.sent.length; i < 20; i++) assert.equal(test.post(test.payload()).ok, true);
assert.equal(test.post(test.payload()).ok, false);
for (let hour = 1; hour <= 3; hour++) {
  test.state.now += 3600001;
  for (let i = 0; i < 20; i++) assert.equal(test.post(test.payload()).ok, true);
}
assert.equal(test.state.sent.length, 80);
test.state.now += 3600001;
assert.equal(test.post(test.payload()).ok, false);
test.state.now += 86400001;
assert.equal(test.post(test.payload()).ok, true);
assert.equal(Object.keys(JSON.parse(test.properties.get('GHIEN_MAIL_STATE')).nonces).length, 1);
test.state.now += 3600001;
test.state.failSend = true;
const failed = test.payload();
assert.equal(test.post(failed).ok, false);
test.state.failSend = false;
assert.equal(test.post(failed).ok, false);
assert.equal(test.state.locked, false);

console.log('PASS Apps Script setup, required current origin, HMAC, tampering, replay, expiry, input limits, recipient/link restrictions, lock, quota guards and delivery failure. No real emails sent.');
