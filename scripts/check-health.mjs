const origin = process.env.HEALTHCHECK_URL;
if (!origin) throw new Error('Set HEALTHCHECK_URL to the deployed /api/health URL.');
const url = new URL(origin);
if (url.username || url.password || url.search || url.hash || url.pathname !== '/api/health') throw new Error('Use a health URL without credentials, query or fragment.');
if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname))) throw new Error('Health checks require HTTPS or local loopback.');
const started = Date.now();
try {
  const response = await fetch(url, { signal: AbortSignal.timeout(10000), redirect: 'error' });
  const data = await response.json();
  const ok = response.status === 200 && data.status === 'ok';
  console.log(JSON.stringify({ event: 'healthcheck', timestamp: new Date().toISOString(), ok, status: response.status, durationMs: Date.now() - started }));
  if (!ok) process.exitCode = 1;
} catch {
  console.log(JSON.stringify({ event: 'healthcheck', timestamp: new Date().toISOString(), ok: false, durationMs: Date.now() - started }));
  process.exitCode = 1;
}
