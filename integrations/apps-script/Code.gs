// Single-purpose mail gateway. Only signed password-reset requests are accepted.
// No Gmail inbox access, arbitrary subjects, attachments or recipient lists.
function initializeGateway() {
  const properties = PropertiesService.getScriptProperties();
  if (!properties.getProperty('GHIEN_MAIL_SECRET')) {
    const entropy = [Utilities.getUuid(), Utilities.getUuid(), Utilities.getUuid(), Utilities.getUuid()].join(':');
    const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, entropy, Utilities.Charset.UTF_8);
    properties.setProperty('GHIEN_MAIL_SECRET', hex_(bytes));
  }
  if (!properties.getProperty('GHIEN_SITE_ORIGIN')) {
    properties.setProperty('GHIEN_SITE_ORIGIN', 'https://ghien-audio.daithien-long-tanlon.chatgpt.site');
  }
  // Requires the owner to grant only script.send_mail. This does not send a message.
  MailApp.getRemainingDailyQuota();
  return {ready: true};
}

function doGet() {
  const properties = PropertiesService.getScriptProperties();
  return json_({ready: /^[a-f0-9]{64}$/.test(properties.getProperty('GHIEN_MAIL_SECRET') || '')});
}

function doPost(event) {
  let lock;
  try {
    if (!event || !event.postData || typeof event.postData.contents !== 'string' || event.postData.contents.length > 4096) return json_({ok: false});
    const input = JSON.parse(event.postData.contents);
    if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).sort().join(',') !== 'email,link,nonce,signature,timestamp') return json_({ok: false});
    const properties = PropertiesService.getScriptProperties();
    const secret = properties.getProperty('GHIEN_MAIL_SECRET') || '';
    const origin = properties.getProperty('GHIEN_SITE_ORIGIN') || '';
    const now = Date.now();
    if (!/^[a-f0-9]{64}$/.test(secret) || !/^https:\/\/[^/\\?#@\s]+$/.test(origin)) return json_({ok: false});
    if (!Number.isSafeInteger(input.timestamp) || Math.abs(Math.floor(now / 1000) - input.timestamp) > 120) return json_({ok: false});
    if (typeof input.email !== 'string' || input.email.length > 254 || !/^[^<>,;\s@]+@[^<>,;\s@]+\.[^<>,;\s@]+$/.test(input.email)) return json_({ok: false});
    if (typeof input.nonce !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(input.nonce)) return json_({ok: false});
    const prefix = origin + '/reset-password#token=';
    if (typeof input.link !== 'string' || !input.link.startsWith(prefix) || !/^[a-f0-9]{64}$/.test(input.link.slice(prefix.length))) return json_({ok: false});
    if (typeof input.signature !== 'string' || !/^[a-f0-9]{64}$/.test(input.signature)) return json_({ok: false});
    const signed = JSON.stringify([input.timestamp, input.nonce, input.email, input.link]);
    const expected = hex_(Utilities.computeHmacSha256Signature(signed, secret, Utilities.Charset.UTF_8));
    if (!equal_(expected, input.signature)) return json_({ok: false});
    lock = LockService.getScriptLock();
    if (!lock.tryLock(1000)) return json_({ok: false});
    const state = JSON.parse(properties.getProperty('GHIEN_MAIL_STATE') || '{}');
    state.nonces = state.nonces || {};
    Object.keys(state.nonces).forEach(key => { if (state.nonces[key] < now) delete state.nonces[key]; });
    if (state.nonces[input.nonce]) return json_({ok: false});
    if (!state.dayStart || now - state.dayStart >= 86400000) { state.dayStart = now; state.dayCount = 0; }
    if (!state.hourStart || now - state.hourStart >= 3600000) { state.hourStart = now; state.hourCount = 0; }
    if (state.dayCount >= 80 || state.hourCount >= 20 || MailApp.getRemainingDailyQuota() <= 10) return json_({ok: false});
    // Persist before sending: replaying a request can never send a second email.
    state.nonces[input.nonce] = (input.timestamp + 120) * 1000 + 2000;
    state.dayCount += 1;
    state.hourCount += 1;
    properties.setProperty('GHIEN_MAIL_STATE', JSON.stringify(state));
    MailApp.sendEmail({
      to: input.email,
      name: 'Ghiền Audio',
      subject: 'Đặt lại mật khẩu Ghiền Audio',
      body: 'Bạn vừa yêu cầu đặt lại mật khẩu Ghiền Audio.\n\nMở link sau để tạo mật khẩu mới:\n' + input.link + '\n\nLink có hiệu lực trong 30 phút và chỉ dùng được một lần.\nNếu không phải bạn yêu cầu, hãy bỏ qua email này. Mật khẩu hiện tại của bạn vẫn được giữ nguyên.'
    });
    return json_({ok: true});
  } catch (error) {
    // Never expose or log email addresses, reset links, signatures or secrets.
    return json_({ok: false});
  } finally {
    if (lock && lock.hasLock()) lock.releaseLock();
  }
}

function hex_(bytes) { return bytes.map(value => ((value + 256) % 256).toString(16).padStart(2, '0')).join(''); }
function equal_(a, b) { if (a.length !== b.length) return false; let mismatch = 0; for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i); return mismatch === 0; }
function json_(value) { return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON); }
