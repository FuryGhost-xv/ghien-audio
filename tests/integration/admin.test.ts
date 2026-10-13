import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { adminAction, bootstrapAdmin, requireAdmin } from '../../features/admin/server/admin';
import { readHome, saveHome } from '../../features/catalog/server/home-config';
import { chapterManagement, uploadChapterAudio, readAdminChapterAudio } from '../../features/admin/server/admin-chapters';
import { importPreviewNovels, restorePreviewNovels } from '../../features/admin/server/preview-import';
import { previewNovels, replacedPreviewIds } from '../../features/admin/data/preview-novels';
import { createDatabase, createBucket, seedNovel, seedChapter, seedUser, signIn, novelData, NOVEL, OTHER_NOVEL, CHAPTER, DRAFT, USER_A, USER_B, AUDIO_KEY } from '../support/storage';
import { request, runtime, ORIGIN } from '../support/runtime';
let store:ReturnType<typeof createDatabase>,storage:ReturnType<typeof createBucket>;
beforeEach(()=>{store=createDatabase();storage=createBucket();seedNovel(store.sql);seedNovel(store.sql,OTHER_NOVEL,0);seedChapter(store.sql);seedUser(store.sql,USER_A,'ADMIN');seedUser(store.sql,USER_B);signIn(store.sql);});
afterEach(()=>store.close());
const fields={title:'Sửa tên',author:'Tác giả',alternativeTitle:null,description:'Mô tả',genres:['Tiên hiệp','Tiên hiệp'],tags:['mới'],status:'ONGOING'};
describe('I-ADMIN: role, revisions and audit atomicity',()=>{
  it('distinguishes missing account and listener; dashboard reflects current storage',async()=>{
    const dashboard=await adminAction(store.db,storage.bucket,request('admin/dashboard'),'admin/dashboard');
    if (!('novels' in dashboard)) throw new Error('Expected dashboard response');
    expect(dashboard.novels).toHaveLength(2);
    runtime.cookies.clear();await expect(requireAdmin(store.db)).rejects.toMatchObject({status:401});
    signIn(store.sql,USER_B);await expect(requireAdmin(store.db)).rejects.toMatchObject({status:403});
  });
  it('saves fields/overrides and audit once; rejects stale revisions and invented genre',async()=>{
    const saved=await adminAction(store.db,storage.bucket,request('admin/novels/'+NOVEL,'POST'),'admin/novels/'+NOVEL,{revision:1,visible:false,fields,markUpdated:true});
    if (!('novel' in saved)) throw new Error('Expected saved novel response');
    expect(saved.novel).toMatchObject({title:'Sửa tên',visible:false,revision:2,genres:['Tiên hiệp']});
    expect(store.sql.prepare('SELECT COUNT(*) n FROM admin_audit').get()?.n).toBe(1);expect(JSON.parse(String(store.sql.prepare('SELECT admin_overrides FROM novels WHERE id=?').get(NOVEL)?.admin_overrides)).title).toBe('Sửa tên');
    await expect(adminAction(store.db,storage.bucket,request('admin/novels/'+NOVEL,'POST'),'admin/novels/'+NOVEL,{revision:1,visible:true,fields})).rejects.toMatchObject({status:409});
    await expect(adminAction(store.db,storage.bucket,request('admin/novels/'+NOVEL,'POST'),'admin/novels/'+NOVEL,{revision:2,visible:true,fields:{...fields,genres:['Tự nghĩ ra']}})).rejects.toMatchObject({status:400});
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
describe('I-PREVIEW: transactional import/restore against real migration schema',()=>{
  it('idempotently imports preview metadata without audio and restores previous visibility',async()=>{
    for(const id of replacedPreviewIds)seedNovel(store.sql,id,1,'Cũ');
    const first=await importPreviewNovels(store.db,USER_A);expect(first.inserted).toBe(previewNovels.length);expect(first.message).toContain('Chưa có nội dung audio');
    expect((await importPreviewNovels(store.db,USER_A)).inserted).toBe(0);
    expect(store.sql.prepare('SELECT COUNT(*) n FROM chapters').get()?.n).toBe(1);
    for(const id of replacedPreviewIds)expect(store.sql.prepare('SELECT visible FROM novels WHERE id=?').get(id)?.visible).toBe(0);
    await restorePreviewNovels(store.db,USER_A);
    for(const id of replacedPreviewIds)expect(store.sql.prepare('SELECT visible FROM novels WHERE id=?').get(id)?.visible).toBe(1);
    for(const novel of previewNovels)expect(store.sql.prepare('SELECT visible FROM novels WHERE id=?').get(novel.id)?.visible).toBe(0);
  });
  it('restore without backup does not invent changes',async()=>{expect((await restorePreviewNovels(store.db,USER_A)).message).toContain('Chưa có');expect(JSON.parse(String(store.sql.prepare('SELECT data FROM novels WHERE id=?').get(NOVEL)?.data))).toEqual(novelData());});
});
