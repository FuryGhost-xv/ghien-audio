import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminAction, bootstrapAdmin, requireAdmin } from '../../features/admin/server/admin';
import { readHome, saveHome } from '../../features/catalog/server/home-config';
import { chapterManagement, uploadChapterAudio, readAdminChapterAudio } from '../../features/admin/server/admin-chapters';
import { createDatabase, createBucket, seedNovel, seedChapter, seedUser, signIn, NOVEL, OTHER_NOVEL, CHAPTER, DRAFT, USER_A, USER_B, AUDIO_KEY } from '../support/storage';
import { request, runtime, ORIGIN } from '../support/runtime';
let store:ReturnType<typeof createDatabase>,storage:ReturnType<typeof createBucket>;
beforeEach(()=>{store=createDatabase();storage=createBucket();seedNovel(store.sql);seedNovel(store.sql,OTHER_NOVEL,0);seedChapter(store.sql);seedUser(store.sql,USER_A,'ADMIN');seedUser(store.sql,USER_B);signIn(store.sql);});
afterEach(()=>store.close());
const fields={title:'Sửa tên',author:'Tác giả',alternativeTitle:null,description:'Mô tả',genres:['Tiên hiệp','Tiên hiệp'],tags:['mới'],status:'ONGOING'};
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
    // Authentication, target novel, guarded update and audit; no catalog read.
    expect(statements).toHaveBeenCalledTimes(4);
    expect(store.sql.prepare('SELECT COUNT(*) n FROM admin_audit').get()?.n).toBe(1);expect(JSON.parse(String(store.sql.prepare('SELECT admin_overrides FROM novels WHERE id=?').get(NOVEL)?.admin_overrides)).title).toBe('Sửa tên');
    await expect(adminAction(store.db,storage.bucket,request('admin/novels/'+NOVEL,'POST'),'admin/novels/'+NOVEL,{revision:1,visible:true,fields})).rejects.toMatchObject({status:409});
    await expect(adminAction(store.db,storage.bucket,request('admin/novels/'+NOVEL,'POST'),'admin/novels/'+NOVEL,{revision:2,visible:true,fields:{...fields,genres:['Tự nghĩ ra']}})).rejects.toMatchObject({status:400});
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
    expect(store.sql.prepare('SELECT visible FROM novels WHERE id=?').get(created.novel.id)?.visible).toBe(0);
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
    await expect(uploadChapterAudio(store.db,storage.bucket,make(bytes,'application/octet-stream'),user,NOVEL,DRAFT)).rejects.toMatchObject({status:400});
    await expect(uploadChapterAudio(store.db,storage.bucket,make(new Uint8Array(12)),user,NOVEL,DRAFT)).rejects.toMatchObject({status:400});
    await expect(uploadChapterAudio(store.db,storage.bucket,make(bytes,'audio/mpeg',3),user,NOVEL,DRAFT)).rejects.toMatchObject({status:413});
    await expect(uploadChapterAudio(store.db,storage.bucket,make(bytes,'audio/mpeg',13),user,NOVEL,DRAFT)).rejects.toMatchObject({status:400});expect(storage.objects.size).toBe(1);
  });
  it('reads admin audio ranges and refuses empty/missing object',async()=>{
    await storage.bucket.put(AUDIO_KEY,new Uint8Array([1,2,3,4]));
    const response=await readAdminChapterAudio(store.db,storage.bucket,request('admin/chapters/'+CHAPTER+'/audio','GET',undefined,{range:'bytes=1-2'}),CHAPTER);expect(response.status).toBe(206);expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(await(await readAdminChapterAudio(store.db,storage.bucket,request('admin/chapters/'+CHAPTER+'/audio','HEAD'),CHAPTER)).text()).toBe('');
    await storage.bucket.delete(AUDIO_KEY);await expect(readAdminChapterAudio(store.db,storage.bucket,request('admin/chapters/'+CHAPTER+'/audio'),CHAPTER)).rejects.toMatchObject({status:404});
  });
});
