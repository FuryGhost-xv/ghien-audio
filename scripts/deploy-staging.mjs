import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const required = ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'STAGING_WORKER_NAME', 'STAGING_D1_ID', 'STAGING_D1_NAME', 'STAGING_R2_BUCKET', 'STAGING_SITE_URL'];
if (required.some(key => !process.env[key])) throw new Error('Staging credentials and isolated resource configuration are required. No deployment performed.');
for (const key of ['STAGING_WORKER_NAME', 'STAGING_D1_NAME', 'STAGING_R2_BUCKET']) {
  if (!/^ghien-audio-staging-[a-z0-9-]+$/.test(process.env[key])) throw new Error(`${key} must name an isolated ghien-audio-staging-* resource.`);
}
if (!/^[0-9a-f-]{36}$/i.test(process.env.STAGING_D1_ID) || /^00000000-/.test(process.env.STAGING_D1_ID)) throw new Error('Invalid staging D1 identifier.');
const siteUrl = new URL(process.env.STAGING_SITE_URL);
if (siteUrl.protocol !== 'https:' || siteUrl.username || siteUrl.password || siteUrl.search || siteUrl.hash || siteUrl.pathname !== '/' || siteUrl.hostname.endsWith('.chatgpt.site')) throw new Error('Use an isolated HTTPS staging origin; Sites production cannot be targeted.');

mkdirSync('.qa', { recursive: true });
const built = JSON.parse(readFileSync('dist/server/wrangler.json', 'utf8'));
const configPath = path.resolve('.qa/staging-wrangler.json');
writeFileSync(configPath, JSON.stringify({
  name: process.env.STAGING_WORKER_NAME,
  account_id: process.env.CLOUDFLARE_ACCOUNT_ID,
  main: path.resolve('dist/server', built.main),
  compatibility_date: built.compatibility_date,
  compatibility_flags: built.compatibility_flags,
  no_bundle: true,
  assets: { directory: path.resolve('dist/server', built.assets.directory) },
  d1_databases: [{ binding: 'DB', database_id: process.env.STAGING_D1_ID, database_name: process.env.STAGING_D1_NAME, migrations_dir: path.resolve('drizzle') }],
  r2_buckets: [{ binding: 'BUCKET', bucket_name: process.env.STAGING_R2_BUCKET }],
  observability: { enabled: true },
  vars: { PUBLIC_SITE_URL: siteUrl.origin },
}, null, 2));
function wrangler(args) {
  const result = spawnSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', ...args, '--config', configPath], { stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  if (result.error || result.status !== 0) throw new Error('Staging deployment command failed.');
}
wrangler(['d1', 'migrations', 'apply', 'DB', '--remote']);
wrangler(['deploy']);
const response = await fetch(new URL('/api/health', siteUrl), { redirect: 'error', signal: AbortSignal.timeout(10000) });
if (response.status !== 200 || (await response.json()).status !== 'ok') throw new Error('Staging post-deployment readiness failed.');
writeFileSync('outputs/staging-deployment.json', JSON.stringify({ sha: process.env.GITHUB_SHA || null, timestamp: new Date().toISOString(), url: siteUrl.origin, health: 'ok' }, null, 2));
