import { hashPassword } from '../features/accounts/server/password-crypto.ts';
import { readFileSync, readdirSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

// The only database this reset command can target is disposable local QA state.
const built = JSON.parse(readFileSync('dist/server/wrangler.json', 'utf8'));
if (built.d1_databases?.[0]?.database_id !== '00000000-0000-4000-8000-000000000000') throw new Error('E2E requires the local placeholder D1 binding.');
const qaRoot = path.resolve('.qa');
const state = path.resolve(qaRoot, 'state');
if (state !== path.join(process.cwd(), '.qa', 'state')) throw new Error('Unsafe QA state directory.');
mkdirSync(qaRoot, { recursive: true });
if (existsSync(state)) rmSync(state, { recursive: true, force: true });
const quote = value => "'" + String(value).replaceAll("'", "''") + "'";
const ids = ['10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002'];
const novels = ids.map((id, i) => ({ id, title: i ? 'Hành trình ngày mai' : 'Đường đến bình minh', author: 'Tác giả kiểm thử', sourceLanguage: 'vi', coverUrl: '/favicon.svg', backgroundUrl: '/favicon.svg', description: 'Fixture local cho kiểm thử tự động, chưa có audio.', genres: ['Tiên hiệp'], tags: ['kiểm thử'], status: 'ONGOING', isPreview: true, audioReleaseStatus: 'UPCOMING', chapterCount: 0, totalDurationSeconds: 0, listeningCount: 0, followers: 0, updatedAt: new Date().toISOString() }));
const audioNovelId = '10000000-0000-4000-8000-000000000003';
const chapterId = '20000000-0000-4000-8000-000000000003';
const audioKey = `${audioNovelId}/${chapterId}/${'c'.repeat(64)}.mp3`;
novels.push({ ...novels[0], id: audioNovelId, title: 'Audio im lặng kiểm thử', isPreview: false, chapterCount: 1, totalDurationSeconds: 20 });
novels.push({...novels[0],id:'10000000-0000-4000-8000-000000000004',title:'Truyện quản trị QA'});
// Dedicated local fixtures for combined filters and title relevance.
novels.push({...novels[0],id:'10000000-0000-4000-8000-000000000005',title:'Bình Minh',genres:['Tiên hiệp','Phiêu lưu'],chapterCount:1000,audioChapterCount:1,isPreview:false,status:'ONGOING'});
novels.push({...novels[0],id:'10000000-0000-4000-8000-000000000006',title:'Bình Minh Phương Xa',genres:['Tiên hiệp','Phiêu lưu'],chapterCount:50,audioChapterCount:1,isPreview:false,status:'COMPLETED'});
novels.push({...novels[0],id:'10000000-0000-4000-8000-000000000007',title:'Câu chuyện của tác giả',author:'Bình Minh',genres:['Tiên hiệp'],chapterCount:200,audioChapterCount:1,isPreview:false,status:'ONGOING',listeningCount:99999});
// Eighth story exercises overflow and wrapping of the seven-column desktop rail.
novels.push({...novels[0],id:'10000000-0000-4000-8000-000000000008',title:'Truyện kiểm thử băng chuyền'});
let sql = readdirSync('drizzle').filter(file => file.endsWith('.sql') && !file.includes('_seed_')).sort().map(file => readFileSync(path.join('drizzle', file), 'utf8')).join('\n');
sql += '\n' + novels.map(novel => `INSERT INTO novels(id,data,visible,revision) VALUES(${quote(novel.id)},${quote(JSON.stringify(novel))},1,1);`).join('\n');
sql += `\nINSERT INTO chapters(id,novel_id,data,audio_key) VALUES(${quote(chapterId)},${quote(audioNovelId)},${quote(JSON.stringify({id:chapterId,novelId:audioNovelId,number:1,title:'MP3 im lặng',status:'PUBLISHED',durationSeconds:20,publishedAt:new Date().toISOString()}))},${quote(audioKey)});`;
const qaAdminHash=await hashPassword('QA-Local-Only-2026!');
sql += `\nINSERT INTO users(id,email,name,password_hash,created_at,role) VALUES('30000000-0000-4000-8000-000000000001','qa-admin@example.invalid','QA Quản trị',${quote(qaAdminHash)},${quote(new Date().toISOString())},'ADMIN');`;
const fixture = path.join(qaRoot, 'fixture.sql');
writeFileSync(fixture, sql);
const result = spawnSync(process.execPath, ['--import', './scripts/sites-env.mjs', './node_modules/wrangler/bin/wrangler.js', 'd1', 'execute', 'DB', '--local', '--config', 'dist/server/wrangler.json', '--persist-to', state, '--file', fixture], { stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CLOUDFLARE_CF_FETCH_ENABLED: 'false' } });
if (result.error || result.status !== 0) throw new Error('Local E2E migrations failed.');
const uploaded = spawnSync(process.execPath, ['--import', './scripts/sites-env.mjs', './node_modules/wrangler/bin/wrangler.js', 'r2', 'object', 'put', 'site-creator-r2/'+audioKey, '--local', '--config', 'dist/server/wrangler.json', '--persist-to', state, '--file', 'tests/fixtures/silence.mp3'], { stdio: 'inherit' });
if (uploaded.error || uploaded.status !== 0) throw new Error('Local E2E MP3 fixture failed.');
