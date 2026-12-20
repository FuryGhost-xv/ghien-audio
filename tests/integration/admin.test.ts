import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminAction, bootstrapAdmin, requireAdmin } from '../../features/admin/server/admin';
import { readHome, saveHome } from '../../features/catalog/server/home-config';
import { chapterManagement, uploadChapterAudio, readAdminChapterAudio, MAX_AUDIO_BYTES } from '../../features/admin/server/admin-chapters';
import { createWaveFile } from '../../features/production/domain/text-chunks';
import { recordListeningCompletion } from '../../features/listening/server/listening-completions';
import { readFollows } from '../../features/library/server/follows';
import { createDatabase, createBucket, seedNovel, seedChapter, seedUser, signIn, NOVEL, OTHER_NOVEL, CHAPTER, DRAFT, USER_A, USER_B, AUDIO_KEY } from '../support/storage';
import { request, runtime, ORIGIN } from '../support/runtime';
let store:ReturnType<typeof createDatabase>,storage:ReturnType<typeof createBucket>;
beforeEach(()=>{store=createDatabase();storage=createBucket();seedNovel(store.sql);seedNovel(store.sql,OTHER_NOVEL,0);seedChapter(store.sql);seedUser(store.sql,USER_A,'ADMIN');seedUser(store.sql,USER_B);signIn(store.sql);});
afterEach(()=>store.close());
const fields={title:'Sửa tên',author:'Tác giả',alternativeTitle:null,description:'Mô tả',genres:['Tiên hiệp','Tiên hiệp'],tags:['mới'],status:'ONGOING'};
function waveUpload(bytes: Uint8Array, mime = 'audio/wav', size = bytes.length) {
  // Split the header across reads, then send the payload separately to exercise stream bounds.
  const body = new ReadableStream<Uint8Array>({ start(controller) {
    for (const part of [bytes.subarray(0, 7), bytes.subarray(7, 44), bytes.subarray(44)]) if (part.length) controller.enqueue(part);
    controller.close();
  } });
  const init: RequestInit & { duplex: 'half' } = { method: 'PUT', duplex: 'half', headers: { origin: ORIGIN, 'content-type': mime, 'content-length': String(size) }, body };
  return new Request(`${ORIGIN}/api/admin/novels/${NOVEL}/chapters/${DRAFT}/audio`, init);
}
describe('I-ADMIN: role, revisions and audit atomicity',()=>{
  it('distinguishes missing account and listener; dashboard reflects current storage',async()=>{
    const batches=vi.spyOn(store.db,'batch');
    const statement=Object.getPrototypeOf(store.db.prepare('SELECT 1'));
    const reads=vi.spyOn(statement,'all'),singleReads=vi.spyOn(statement,'first');
    const dashboard=await adminAction(store.db,storage.bucket,request('admin/dashboard'),'admin/dashboard');
    if (!('novels' in dashboard) || !dashboard.novels || !dashboard.audit) throw new Error('Expected dashboard response');
    expect(dashboard.novels).toHaveLength(2);
    expect(dashboard.novels.map(n=>n.id)).toEqual([NOVEL,OTHER_NOVEL]);
    expect(dashboard.novels.map(n=>n.visible)).toEqual([true,false]);
    expect(dashboard.totals).toEqual({total:2,visible:1});
    expect(dashboard.audit).toEqual([]);
    expect(batches.mock.calls[0][0]).toHaveLength(3);
    expect(batches).toHaveBeenCalledTimes(2);
    expect(reads).not.toHaveBeenCalled();
    // Session and home settings are the only unbatched reads: four D1 calls total.
    expect(singleReads).toHaveBeenCalledTimes(2);
    runtime.cookies.clear();await expect(requireAdmin(store.db)).rejects.toMatchObject({status:401});
    signIn(store.sql,USER_B);await expect(requireAdmin(store.db)).rejects.toMatchObject({status:403});
  });
  it('keeps empty dashboard totals and the newest audit entries in order',async()=>{
    store.sql.prepare('DELETE FROM novels').run();
    const insert=store.sql.prepare('INSERT INTO admin_audit(id,actor,action,target,details,created_at) VALUES(?,?,?,?,?,?)');
    for(let i=0;i<25;i++)insert.run(String(i).padStart(2,'0'),USER_A,'test',NOVEL,'{}',`2026-01-${String(i+1).padStart(2,'0')}T00:00:00Z`);
    const dashboard=await adminAction(store.db,storage.bucket,request('admin/dashboard'),'admin/dashboard');
    if(!('novels' in dashboard)||!dashboard.novels||!dashboard.audit)throw new Error('Expected dashboard response');
    expect(dashboard.novels).toEqual([]);
    expect(dashboard.totals).toEqual({total:0,visible:null});
    expect(dashboard.audit).toHaveLength(20);
    expect(dashboard.audit[0]).toMatchObject({action:'test',target:NOVEL,createdAt:'2026-01-25T00:00:00Z'});
    expect(dashboard.audit[19]).toMatchObject({createdAt:'2026-01-06T00:00:00Z'});
  });
  it('saves fields/overrides and audit once; rejects stale revisions and invented genre',async()=>{
    const statements=vi.spyOn(store.db,'prepare');
    const saved=await adminAction(store.db,storage.bucket,request('admin/novels/'+NOVEL,'POST'),'admin/novels/'+NOVEL,{revision:1,visible:false,fields,markUpdated:true});
    if (!('novel' in saved)) throw new Error('Expected saved novel response');
    expect(saved.novel).toMatchObject({title:'Sửa tên',visible:false,revision:2,genres:['Tiên hiệp']});
    // Authentication, target novel, guarded update, audit and current row; no catalog read.
    expect(statements).toHaveBeenCalledTimes(5);
    expect(store.sql.prepare('SELECT COUNT(*) n FROM admin_audit').get()?.n).toBe(1);expect(JSON.parse(String(store.sql.prepare('SELECT admin_overrides FROM novels WHERE id=?').get(NOVEL)?.admin_overrides)).title).toBe('Sửa tên');
    await expect(adminAction(store.db,storage.bucket,request('admin/novels/'+NOVEL,'POST'),'admin/novels/'+NOVEL,{revision:1,visible:true,fields})).rejects.toMatchObject({status:409});
    await expect(adminAction(store.db,storage.bucket,request('admin/novels/'+NOVEL,'POST'),'admin/novels/'+NOVEL,{revision:2,visible:true,fields:{...fields,genres:['Tự nghĩ ra']}})).rejects.toMatchObject({status:400});
  });
  it('patches only edited fields while preserving concurrent listening and follows, both images and null/array values', async () => {
    const coverUrl = '/covers/portrait.webp', backgroundUrl = '/covers/landscape.webp';
    store.sql.prepare("UPDATE novels SET data=json_set(data,'$.alternativeTitle',?,'$.coverUrl',?,'$.backgroundUrl',?),admin_overrides=? WHERE id=?")
      .run('Tên khác', coverUrl, backgroundUrl, JSON.stringify({ coverUrl, backgroundUrl, status: 'ONGOING' }), NOVEL);
    const before = JSON.parse(String(store.sql.prepare('SELECT data FROM novels WHERE id=?').get(NOVEL)?.data));
    const batch = store.db.batch.bind(store.db);
    vi.spyOn(store.db, 'batch').mockImplementationOnce(async statements => {
      await recordListeningCompletion(store.db, 'account:' + USER_B, { novelId: NOVEL, chapterId: CHAPTER });
      store.sql.prepare("INSERT INTO collection_items(id,listener,novel_id,kind) VALUES(?,?,?,'follow')")
        .run(crypto.randomUUID(), 'account:' + USER_B, NOVEL);
      return batch(statements);
    });
    const edited = { title: 'Tên vừa sửa', author: before.author, alternativeTitle: null, description: before.description, genres: before.genres, tags: [], status: before.status };
    const saved = await adminAction(store.db, storage.bucket, request('admin/novels/' + NOVEL, 'POST'), 'admin/novels/' + NOVEL, { revision: 1, visible: true, fields: edited });
    if (!('novel' in saved)) throw new Error('Expected saved novel response');
    const expected = { ...before, title: edited.title, alternativeTitle: null, tags: [], listeningCount: 1 };
    expect(saved.novel).toEqual({ ...expected, visible: true, revision: 2 });
    const current = store.sql.prepare('SELECT data,admin_overrides FROM novels WHERE id=?').get(NOVEL)!;
    expect(JSON.parse(String(current.data))).toEqual(expected);
    expect(JSON.parse(String(current.admin_overrides))).toEqual({ coverUrl, backgroundUrl, status: 'ONGOING', title: edited.title, alternativeTitle: null, tags: [] });
    expect((await readFollows(store.db, 'account:' + USER_B, NOVEL))[0]).toMatchObject({ followers: 1, following: true });
    expect(JSON.parse(String(store.sql.prepare('SELECT details FROM admin_audit').get()?.details))).toEqual({
      before: { title: before.title, alternativeTitle: 'Tên khác', tags: before.tags },
      after: { title: edited.title, alternativeTitle: null, tags: [] },
    });
  });
  it('keeps all metadata when only visibility changes and rejects a revision changed during saving', async () => {
    const before = JSON.parse(String(store.sql.prepare('SELECT data FROM novels WHERE id=?').get(NOVEL)?.data));
    const unchanged = { title: before.title, author: before.author, alternativeTitle: before.alternativeTitle, description: before.description, genres: before.genres, tags: before.tags, status: before.status };
    const input = { revision: 1, visible: false, fields: unchanged };
    await adminAction(store.db, storage.bucket, request('admin/novels/' + NOVEL, 'POST'), 'admin/novels/' + NOVEL, input);
    expect(JSON.parse(String(store.sql.prepare('SELECT data FROM novels WHERE id=?').get(NOVEL)?.data))).toEqual(before);
    expect(JSON.parse(String(store.sql.prepare('SELECT details FROM admin_audit').get()?.details))).toEqual({ before: { visible: true }, after: { visible: false } });
    const batch = store.db.batch.bind(store.db);
    vi.spyOn(store.db, 'batch').mockImplementationOnce(statements => {
      store.sql.prepare("UPDATE novels SET data=json_set(data,'$.title','Tên từ phiên khác'),revision=revision+1 WHERE id=?").run(NOVEL);
      return batch(statements);
    });
    await expect(adminAction(store.db, storage.bucket, request('admin/novels/' + NOVEL, 'POST'), 'admin/novels/' + NOVEL, { ...input, revision: 2, fields: { ...unchanged, title: 'Không được ghi đè' } })).rejects.toMatchObject({ status: 409 });
    expect(JSON.parse(String(store.sql.prepare('SELECT data FROM novels WHERE id=?').get(NOVEL)?.data)).title).toBe('Tên từ phiên khác');
    expect(store.sql.prepare('SELECT COUNT(*) n FROM admin_audit').get()?.n).toBe(1);
  });
  it('accepts existing custom genres and preserves legacy string/missing/null values',async()=>{
    store.sql.prepare("UPDATE novels SET data=json_set(data,'$.genres',json(?)) WHERE id=?").run(JSON.stringify(['Thể loại cũ']),OTHER_NOVEL);
    const missing='10000000-0000-4000-8000-000000000003',empty='10000000-0000-4000-8000-000000000004';
    seedNovel(store.sql,missing);seedNovel(store.sql,empty);
    store.sql.prepare("UPDATE novels SET data=json_remove(data,'$.genres') WHERE id=?").run(missing);
    store.sql.prepare("UPDATE novels SET data=json_set(data,'$.genres',NULL) WHERE id=?").run(empty);
    const scalar='10000000-0000-4000-8000-000000000005';seedNovel(store.sql,scalar,0);
    store.sql.prepare("UPDATE novels SET data=json_set(data,'$.genres',?) WHERE id=?").run('Thể loại chuỗi cũ',scalar);
    const saved=await adminAction(store.db,storage.bucket,request('admin/novels/'+NOVEL,'POST'),'admin/novels/'+NOVEL,{revision:1,visible:true,fields:{...fields,genres:['Thể loại cũ','Tiên hiệp','Thể loại cũ','Thể loại chuỗi cũ']}});
    if(!('novel' in saved))throw new Error('Expected saved novel response');
    expect(saved.novel.genres).toEqual(['Thể loại cũ','Tiên hiệp','Thể loại chuỗi cũ']);
    await expect(adminAction(store.db,storage.bucket,request('admin/novels/'+NOVEL,'POST'),'admin/novels/'+NOVEL,{revision:2,visible:true,fields:{...fields,genres:['Không tồn tại']}})).rejects.toMatchObject({status:400});
    expect(store.sql.prepare('SELECT COUNT(*) n FROM admin_audit').get()?.n).toBe(1);
  });
  it('creates a hidden novel, then accepts its first draft chapter',async()=>{
    const created=await adminAction(store.db,storage.bucket,request('admin/novels','POST'),'admin/novels',{title:' Truyện mới ',author:'Tác giả mới',sourceLanguage:'Tiếng Trung'});
    if(!('novel' in created))throw new Error('Expected created novel response');
    expect(created.novel).toMatchObject({title:'Truyện mới',visible:false,revision:0,chapterCount:0});
    expect(store.sql.prepare('SELECT status FROM novels WHERE id=?').get(created.novel.id)?.status).toBe(0);
    expect(store.sql.prepare('SELECT action FROM admin_audit WHERE target=?').get(created.novel.id)?.action).toBe('novel.create');
    const user=await requireAdmin(store.db),chapterId=crypto.randomUUID();
    const saved=await chapterManagement(store.db,storage.bucket,user,created.novel.id,'POST',{id:chapterId,revision:0,number:1,title:'Chương đầu',published:false});
    expect(saved.novel).toMatchObject({id:created.novel.id,revision:1,chapterCount:0});
    expect(store.sql.prepare('SELECT managed_by FROM chapters WHERE id=?').get(chapterId)?.managed_by).toBe('cloud');
  });
  it('home uses revisions and rejects duplicate/missing IDs without an audit',async()=>{
    expect(await readHome(store.db,storage.bucket)).toEqual({config:{mode:'auto',ids:[]},revision:0});
    const saved=await saveHome(store.db,{mode:'priority',ids:[NOVEL]},0,USER_A);expect(saved.revision).toBe(1);
    expect((await readHome(store.db,storage.bucket)).config.ids).toEqual([NOVEL]);
    await expect(saveHome(store.db,{mode:'auto',ids:[]},0,USER_A)).rejects.toMatchObject({status:409});
    await expect(saveHome(store.db,{mode:'manual',ids:[NOVEL,NOVEL]},1,USER_A)).rejects.toThrow('trùng');
    await expect(saveHome(store.db,{mode:'priority',ids:['90000000-0000-4000-8000-000000000001']},1,USER_A)).rejects.toThrow();
    expect(store.sql.prepare('SELECT COUNT(*) n FROM admin_audit').get()?.n).toBe(1);
  });
  it('validates all 200 homepage IDs in one statement and rejects missing/duplicate IDs before writes',async()=>{
    const ids=Array.from({length:200},(_,i)=>`11000000-0000-4000-8000-${String(i).padStart(12,'0')}`);
    ids.forEach(id=>seedNovel(store.sql,id));
    const statements=vi.spyOn(store.db,'prepare'),batches=vi.spyOn(store.db,'batch');
    const config={mode:'manual',ids};
    expect(await saveHome(store.db,config,0,USER_A)).toMatchObject({config,revision:1});
    expect(statements).toHaveBeenCalledTimes(3);
    expect(batches).toHaveBeenCalledTimes(1);
    expect((await readHome(store.db,storage.bucket)).config.ids).toEqual(ids);
    const missing=[...ids.slice(0,199),'99000000-0000-4000-8000-000000000001'];
    await expect(saveHome(store.db,{mode:'manual',ids:missing},1,USER_A)).rejects.toThrow('bị gỡ');
    await expect(saveHome(store.db,{mode:'manual',ids:[...ids.slice(0,199),ids[0]]},1,USER_A)).rejects.toThrow('trùng');
    expect(store.sql.prepare('SELECT COUNT(*) n FROM admin_audit').get()?.n).toBe(1);
    expect((await readHome(store.db,storage.bucket)).revision).toBe(1);
  });
  it('admin bootstrap is idempotent and cannot create a second admin',async()=>{
    expect((await bootstrapAdmin(store.db,{email:' A@EXAMPLE.INVALID '})).user.role).toBe('ADMIN');
    await expect(bootstrapAdmin(store.db,{email:'b@example.invalid'})).rejects.toMatchObject({status:409});
    await expect(bootstrapAdmin(store.db,{email:'missing@example.invalid'})).rejects.toMatchObject({status:404});
    store.sql.prepare("UPDATE users SET role='LISTENER' WHERE id=?").run(USER_A);
    expect((await bootstrapAdmin(store.db,{email:'b@example.invalid'})).user.role).toBe('ADMIN');
    expect(store.sql.prepare('SELECT action FROM admin_audit').get()?.action).toBe('admin.bootstrap');
  });
});
describe('I-CHAPTER: cloud ownership, publication and validated uploads',()=>{
  it('returns the updated novel in the same batch as the chapter/audit write and rejects stale revisions',async()=>{
    const user=await requireAdmin(store.db);
    const reads=vi.spyOn(Object.getPrototypeOf(store.db.prepare('SELECT 1')),'first');
    const batches=vi.spyOn(store.db,'batch');
    const input={id:DRAFT,revision:1,number:2,title:'Nháp',published:false};
    const saved=await chapterManagement(store.db,storage.bucket,user,NOVEL,'POST',input);
    expect(saved.novel).toMatchObject({id:NOVEL,visible:true,revision:2,chapterCount:1,audioChapterCount:1,totalDurationSeconds:120});
    expect(reads).toHaveBeenCalledTimes(3);
    expect(batches).toHaveBeenCalledTimes(1);
    expect(batches.mock.calls[0][0]).toHaveLength(4);
    expect(store.sql.prepare('SELECT COUNT(*) n FROM admin_audit').get()?.n).toBe(1);
    await expect(chapterManagement(store.db,storage.bucket,user,NOVEL,'POST',input)).rejects.toMatchObject({status:409});
    expect(store.sql.prepare('SELECT COUNT(*) n FROM admin_audit').get()?.n).toBe(1);
  });
  it('rejects a revision changed after validation without saving a chapter or audit',async()=>{
    const user=await requireAdmin(store.db),batch=store.db.batch.bind(store.db);
    vi.spyOn(store.db,'batch').mockImplementationOnce(statements=>{
      store.sql.prepare('UPDATE novels SET revision=revision+1 WHERE id=?').run(NOVEL);
      return batch(statements);
    });
    await expect(chapterManagement(store.db,storage.bucket,user,NOVEL,'POST',{id:DRAFT,revision:1,number:2,title:'Nháp',published:false})).rejects.toMatchObject({status:409});
    expect(store.sql.prepare('SELECT id FROM chapters WHERE id=?').get(DRAFT)).toBeUndefined();
    expect(store.sql.prepare('SELECT revision FROM novels WHERE id=?').get(NOVEL)?.revision).toBe(2);
    expect(store.sql.prepare('SELECT COUNT(*) n FROM admin_audit').get()?.n).toBe(0);
  });
  it('lists draft/admin audio, saves draft, then requires audio before publication',async()=>{
    const user=await requireAdmin(store.db);expect((await chapterManagement(store.db,storage.bucket,user,NOVEL,'GET')).chapters![0].audioUrl).toBe('/api/admin/chapters/'+CHAPTER+'/audio');
    const saved=await chapterManagement(store.db,storage.bucket,user,NOVEL,'POST',{id:DRAFT,revision:1,number:2,title:'  Nháp  ',published:false});expect(saved.novel.revision).toBe(2);
    expect(store.sql.prepare('SELECT managed_by FROM chapters WHERE id=?').get(DRAFT)?.managed_by).toBe('cloud');
    await expect(chapterManagement(store.db,storage.bucket,user,NOVEL,'POST',{id:DRAFT,revision:2,number:2,title:'Nháp',published:true})).rejects.toThrow('audio');
    await expect(chapterManagement(store.db,storage.bucket,user,NOVEL,'POST',{id:DRAFT,revision:1,number:2,title:'Nháp',published:false})).rejects.toMatchObject({status:409});
    await expect(chapterManagement(store.db,storage.bucket,user,NOVEL,'POST',{id:DRAFT,revision:2,number:1,title:'Trùng',published:false})).rejects.toMatchObject({status:409});
  });
  it('validates uploader metadata, duration and key prefix then refreshes counts atomically',async()=>{
    const user=await requireAdmin(store.db),key=`${NOVEL}/${DRAFT}/${'d'.repeat(64)}.mp3`,input={id:DRAFT,revision:1,number:2,title:'Hai',published:true,audioKey:key,durationSeconds:60};
    await storage.bucket.put(key,new Uint8Array([1]),{customMetadata:{uploadedBy:USER_B,chapterId:DRAFT}});
    await expect(chapterManagement(store.db,storage.bucket,user,NOVEL,'POST',input)).rejects.toThrow('phiên quản trị');
    await storage.bucket.put(key,new Uint8Array([1]),{customMetadata:{uploadedBy:USER_A,chapterId:DRAFT}});
    await expect(chapterManagement(store.db,storage.bucket,user,NOVEL,'POST',{...input,durationSeconds:undefined})).rejects.toThrow('thời lượng');
    const saved=await chapterManagement(store.db,storage.bucket,user,NOVEL,'POST',input);expect(saved.novel).toMatchObject({chapterCount:2,totalDurationSeconds:180});
    expect(store.sql.prepare('SELECT COUNT(*) n FROM admin_audit').get()?.n).toBe(1);
    await expect(chapterManagement(store.db,storage.bucket,user,OTHER_NOVEL,'POST',{...input,revision:1})).rejects.toMatchObject({status:409});
  });
  it('uploads valid MP3 without publishing, rejects bad MIME/signature/length and cleans failed object',async()=>{
    const user=await requireAdmin(store.db),bytes=new Uint8Array([0x49,0x44,0x33,0,0,0,0,0,0,0,1,2]);
    const make=(body:Uint8Array,mime='audio/mpeg',length=body.length)=>new Request(ORIGIN+'/api/admin/audio',{method:'PUT',headers:{origin:ORIGIN,'content-type':mime,'content-length':String(length)},body:body as BodyInit});
    const uploaded=await uploadChapterAudio(store.db,storage.bucket,make(bytes),user,NOVEL,DRAFT);expect(uploaded.size).toBe(bytes.length);expect(storage.objects.has(uploaded.audioKey)).toBe(true);expect(store.sql.prepare('SELECT id FROM chapters WHERE id=?').get(DRAFT)).toBeUndefined();
    expect(uploaded.audioKey).toMatch(/\.mp3$/);expect(storage.objects.get(uploaded.audioKey)?.httpMetadata?.contentType).toBe('audio/mpeg');
    await expect(uploadChapterAudio(store.db,storage.bucket,make(bytes,'application/octet-stream'),user,NOVEL,DRAFT)).rejects.toMatchObject({status:400});
    await expect(uploadChapterAudio(store.db,storage.bucket,make(new Uint8Array(12)),user,NOVEL,DRAFT)).rejects.toMatchObject({status:400});
    await expect(uploadChapterAudio(store.db,storage.bucket,make(bytes,'audio/mpeg',3),user,NOVEL,DRAFT)).rejects.toMatchObject({status:413});
    await expect(uploadChapterAudio(store.db,storage.bucket,make(bytes,'audio/mpeg',10),user,NOVEL,DRAFT)).rejects.toMatchObject({status:400});
    await expect(uploadChapterAudio(store.db,storage.bucket,make(bytes,'audio/mpeg',13),user,NOVEL,DRAFT)).rejects.toMatchObject({status:400});expect(storage.objects.size).toBe(1);
  });
  it.each(['audio/wav', 'audio/x-wav', 'audio/wave'])('uploads generated WAV as %s, saves a draft and publishes with ownership metadata', async mime => {
    const user = await requireAdmin(store.db), bytes = createWaveFile([new Uint8Array(48000)]);
    const uploaded = await uploadChapterAudio(store.db, storage.bucket, waveUpload(bytes, mime), user, NOVEL, DRAFT);
    expect(uploaded.audioKey).toMatch(new RegExp(`^${NOVEL}/${DRAFT}/[a-f0-9]{64}\\.wav$`));
    expect(uploaded.size).toBe(bytes.length);
    expect(storage.objects.get(uploaded.audioKey)).toMatchObject({ bytes, httpMetadata: { contentType: 'audio/wav' }, customMetadata: { uploadedBy: USER_A, chapterId: DRAFT, novelId: NOVEL } });
    expect(store.sql.prepare('SELECT id FROM chapters WHERE id=?').get(DRAFT)).toBeUndefined();
    const input = { id: DRAFT, revision: 1, number: 2, title: 'Chương WAV', published: false, audioKey: uploaded.audioKey, durationSeconds: 1 };
    await expect(chapterManagement(store.db, storage.bucket, { ...user, id: USER_B }, NOVEL, 'POST', input)).rejects.toThrow('phiên quản trị');
    const draft = await chapterManagement(store.db, storage.bucket, user, NOVEL, 'POST', input);
    expect(draft.novel).toMatchObject({ revision: 2, chapterCount: 1, audioChapterCount: 1 });
    const published = await chapterManagement(store.db, storage.bucket, user, NOVEL, 'POST', { ...input, revision: 2, published: true });
    expect(published.novel).toMatchObject({ revision: 3, chapterCount: 2, audioChapterCount: 2, totalDurationSeconds: 121 });
    const row = store.sql.prepare('SELECT data,audio_key FROM chapters WHERE id=?').get(DRAFT)!;
    expect(row.audio_key).toBe(uploaded.audioKey);
    expect(JSON.parse(String(row.data))).toMatchObject({ status: 'PUBLISHED', durationSeconds: 1 });
    const response = await readAdminChapterAudio(store.db, storage.bucket, request(`admin/chapters/${DRAFT}/audio`), DRAFT);
    expect(response.headers.get('content-type')).toBe('audio/wav');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
  });
  it.each([
    ['RIFF signature', 0, 0], ['WAVE signature', 8, 0], ['fmt signature', 12, 0], ['data signature', 36, 0],
    ['RIFF length', 4, 1], ['fmt length', 16, 18], ['compressed format', 20, 3], ['zero channels', 22, 0],
    ['zero sample rate', 24, 0], ['byte rate', 28, 1], ['block alignment', 32, 4], ['bit depth', 34, 8], ['data length', 40, 2],
  ] as const)('rejects invalid WAV %s before writing an object', async (_label, offset, value) => {
    const bytes = createWaveFile([new Uint8Array(48)]);
    const view = new DataView(bytes.buffer);
    if ([20, 22, 32, 34].includes(offset)) view.setUint16(offset, value, true);
    else view.setUint32(offset, value, true);
    const put = vi.spyOn(storage.bucket, 'put');
    await expect(uploadChapterAudio(store.db, storage.bucket, waveUpload(bytes), await requireAdmin(store.db), NOVEL, DRAFT)).rejects.toMatchObject({ status: 400 });
    expect(put).not.toHaveBeenCalled();
    expect(store.sql.prepare('SELECT id FROM chapters WHERE id=?').get(DRAFT)).toBeUndefined();
  });
  it('rejects fake, empty, truncated or mismatched WAV/MP3 content types and over-limit uploads', async () => {
    const user = await requireAdmin(store.db), wave = createWaveFile([new Uint8Array(48)]);
    const mp3 = new Uint8Array([0x49, 0x44, 0x33, 0, 0, 0, 0, 0, 0, 0, 1, 2]);
    for (const [bytes, mime] of [[new Uint8Array(44), 'audio/wav'], [createWaveFile([]), 'audio/wav'], [wave.subarray(0, 20), 'audio/wav'], [mp3, 'audio/wav'], [wave, 'audio/mpeg']] as const) {
      await expect(uploadChapterAudio(store.db, storage.bucket, waveUpload(bytes, mime), user, NOVEL, DRAFT)).rejects.toMatchObject({ status: 400 });
    }
    await expect(uploadChapterAudio(store.db, storage.bucket, waveUpload(wave, 'audio/wav', MAX_AUDIO_BYTES + 1), user, NOVEL, DRAFT)).rejects.toMatchObject({ status: 413 });
    expect(storage.objects.size).toBe(0);
  });
  it.each(['short', 'long'] as const)('rejects a %s WAV body after a valid header and removes the incomplete object', async mode => {
    const user = await requireAdmin(store.db), wave = createWaveFile([new Uint8Array(48)]);
    const bytes = mode === 'short' ? wave.subarray(0, wave.length - 2) : new Uint8Array([...wave, 0, 0]);
    const put = vi.spyOn(storage.bucket, 'put'), remove = vi.spyOn(storage.bucket, 'delete');
    await expect(uploadChapterAudio(store.db, storage.bucket, waveUpload(bytes, 'audio/wav', wave.length), user, NOVEL, DRAFT)).rejects.toMatchObject({ status: 400 });
    expect(put).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith(put.mock.calls[0][0]);
    expect(storage.objects.size).toBe(0);
    expect(store.sql.prepare('SELECT id FROM chapters WHERE id=?').get(DRAFT)).toBeUndefined();
  });
  it('reads admin audio ranges and refuses empty/missing object',async()=>{
    await storage.bucket.put(AUDIO_KEY,new Uint8Array([1,2,3,4]));
    const response=await readAdminChapterAudio(store.db,storage.bucket,request('admin/chapters/'+CHAPTER+'/audio','GET',undefined,{range:'bytes=1-2'}),CHAPTER);expect(response.status).toBe(206);expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(await(await readAdminChapterAudio(store.db,storage.bucket,request('admin/chapters/'+CHAPTER+'/audio','HEAD'),CHAPTER)).text()).toBe('');
    await storage.bucket.delete(AUDIO_KEY);await expect(readAdminChapterAudio(store.db,storage.bucket,request('admin/chapters/'+CHAPTER+'/audio'),CHAPTER)).rejects.toMatchObject({status:404});
  });
});
