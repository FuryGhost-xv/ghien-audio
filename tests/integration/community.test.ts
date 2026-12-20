import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { commentsAction } from '../../features/comments/server/comments';
import { profileAction, memberBadgeAction, uploadProfileImage, readProfileImage } from '../../features/accounts/server/profile';
import { createDatabase, createBucket, seedNovel, seedChapter, seedUser, signIn, NOVEL, OTHER_NOVEL, CHAPTER, USER_A, USER_B } from '../support/storage';
import { request, runtime, ORIGIN } from '../support/runtime';
let store:ReturnType<typeof createDatabase>,storage:ReturnType<typeof createBucket>;
beforeEach(()=>{store=createDatabase();storage=createBucket();seedNovel(store.sql);seedNovel(store.sql,OTHER_NOVEL,0);seedChapter(store.sql);seedUser(store.sql);seedUser(store.sql,USER_B);signIn(store.sql);});
afterEach(()=>store.close());
function webp(width=64,height=64,animated=false) {
  const bytes=new Uint8Array(30),view=new DataView(bytes.buffer);bytes.set(new TextEncoder().encode('RIFF'),0);view.setUint32(4,22,true);bytes.set(new TextEncoder().encode('WEBPVP8X'),8);bytes[20]=animated?2:0;
  bytes[24]=(width-1)&255;bytes[25]=((width-1)>>8)&255;bytes[27]=(height-1)&255;bytes[28]=((height-1)>>8)&255;return bytes;
}
function imageRequest(bytes:Uint8Array,mime='image/webp') { return new Request(ORIGIN+'/api/profile/avatar',{method:'POST',headers:{origin:ORIGIN,'content-type':mime},body:bytes as BodyInit}); }
describe('I-PROFILE: authenticated changes and referenced media',()=>{
  it('requires session and scopes profile changes/badges to current account',async()=>{
    await profileAction(store.db,request('profile','POST'),{name:'  Ha\u0300 An  ',bio:'  kiểm thử  '});await memberBadgeAction(store.db,request('profile/badge','POST'),{badge:'bookworm'});
    expect(store.sql.prepare("SELECT name,bio,member_badge FROM users WHERE id=?").get(USER_A)).toMatchObject({name:'Hà An',bio:'kiểm thử',member_badge:'bookworm'});
    expect(store.sql.prepare("SELECT name,member_badge FROM users WHERE id=?").get(USER_B)).toMatchObject({name:'Người kiểm thử',member_badge:'newbie'});
    runtime.cookies.clear();await expect(profileAction(store.db,request('profile'))).rejects.toMatchObject({status:401});
  });
  it('validates fields and rejects method/unknown badge',async()=>{
    await expect(profileAction(store.db,request('profile','POST'),{name:'a',bio:''})).rejects.toThrow();
    await expect(profileAction(store.db,request('profile','POST'),{name:'An',bio:'x'.repeat(301)})).rejects.toThrow();
    await expect(profileAction(store.db,request('profile','PUT'))).rejects.toMatchObject({status:405});
    await expect(memberBadgeAction(store.db,request('profile/badge'),{badge:'bookworm'})).rejects.toMatchObject({status:405});
    await expect(memberBadgeAction(store.db,request('profile/badge','POST'),{badge:'invented'})).rejects.toThrow();
  });
  it('computes stats from actual storage and not supplied profile counts',async()=>{
    store.sql.prepare("INSERT INTO collection_items(id,listener,novel_id,kind) VALUES(lower(hex(randomblob(16))),?,?,?)").run('account:'+USER_A,NOVEL,'follow');store.sql.prepare("INSERT INTO collection_items(id,listener,novel_id,kind) VALUES(lower(hex(randomblob(16))),?,?,?)").run('account:'+USER_A,NOVEL,'favorite');store.sql.prepare("INSERT INTO listening_completions(listener,chapter_id,completed_at) VALUES(?,?,?)").run('account:'+USER_A,CHAPTER,new Date().toISOString());
    await commentsAction(store.db,request('comments','POST'),{action:'create',novelId:NOVEL,comment:'Một bình luận'});
    expect((await profileAction(store.db,request('profile'))).stats).toEqual({following:1,saved:1,listened:1,comments:1});
  });
  it('uploads valid WebP, serves GET/HEAD, then blocks no-longer-referenced object',async()=>{
    const result=await uploadProfileImage(store.db,storage.bucket,imageRequest(webp()),'avatar'),key=result.user!.avatarUrl!.slice('/api/profile/media/'.length);
    expect(key).toContain('profiles/'+USER_A+'/avatar/');expect(storage.objects.has(key)).toBe(true);
    expect((await readProfileImage(store.db,storage.bucket,request('profile/media/'+key),key)).status).toBe(200);
    expect(await(await readProfileImage(store.db,storage.bucket,request('profile/media/'+key,'HEAD'),key)).text()).toBe('');
    await profileAction(store.db,request('profile','POST'),{name:'An',bio:'',removeAvatar:true,removeBanner:true});
    await expect(readProfileImage(store.db,storage.bucket,request('profile/media/'+key),key)).rejects.toMatchObject({status:404});
    await expect(readProfileImage(store.db,storage.bucket,request('profile/media/bad'),'bad')).rejects.toMatchObject({status:404});
  });
  it('rejects invalid formats, oversized dimensions/bytes and animated WebP',async()=>{
    for(const bytes of [new Uint8Array([1,2,3]),webp(513),webp(64,64,true)])await expect(uploadProfileImage(store.db,storage.bucket,imageRequest(bytes),'avatar')).rejects.toMatchObject({status:400});
    await expect(uploadProfileImage(store.db,storage.bucket,imageRequest(webp(),'image/jpeg'),'avatar')).rejects.toMatchObject({status:400});
    await expect(uploadProfileImage(store.db,storage.bucket,imageRequest(new Uint8Array(1024*1024+1)),'avatar')).rejects.toMatchObject({status:413});
    await expect(uploadProfileImage(store.db,storage.bucket,new Request(ORIGIN+'/api/profile/avatar',{method:'POST',headers:{origin:ORIGIN,'content-type':'image/webp'}}),'avatar')).rejects.toThrow('Chưa có ảnh');
  });
  it('accepts a larger banner and enforces per-user hourly upload limit',async()=>{
    await uploadProfileImage(store.db,storage.bucket,imageRequest(webp(1000,1000)),'banner');
    for(let i=0;i<19;i++)await uploadProfileImage(store.db,storage.bucket,imageRequest(webp()),'avatar');
    await expect(uploadProfileImage(store.db,storage.bucket,imageRequest(webp()),'avatar')).rejects.toMatchObject({status:429});
    signIn(store.sql,USER_B);await expect(uploadProfileImage(store.db,storage.bucket,imageRequest(webp()),'avatar')).resolves.toBeDefined();
  });
});
describe('I-COMMENT: thread rules, ownership and optimistic editing',()=>{
  it('creates a root, blocks immediate duplicate and validates visibility and comment text',async()=>{
    await commentsAction(store.db,request('comments','POST'),{action:'create',novelId:NOVEL,comment:'  Nội dung  '});
    expect(store.sql.prepare("SELECT comment FROM comments").get()?.comment).toBe('Nội dung');
    await expect(commentsAction(store.db,request('comments','POST'),{action:'create',novelId:NOVEL,comment:'quá sớm'})).rejects.toMatchObject({status:429});
    await expect(commentsAction(store.db,request('comments','POST'),{action:'create',novelId:OTHER_NOVEL,comment:'truyện ẩn'})).rejects.toMatchObject({status:404});
    await expect(commentsAction(store.db,request('comments','POST'),{action:'create',novelId:NOVEL,comment:' '})).rejects.toThrow();
    expect(await commentsAction(store.db,request('comments?novelId='+NOVEL))).toMatchObject({total:1,items:[{comment:'Nội dung'}]});
  });
  it('allows one reply level, requires same story and leaves removed root placeholder',async()=>{
    await commentsAction(store.db,request('comments','POST'),{action:'create',novelId:NOVEL,comment:'Gốc'});const root=String(store.sql.prepare("SELECT id FROM comments").get()?.id);
    signIn(store.sql,USER_B);await commentsAction(store.db,request('comments','POST'),{action:'create',novelId:NOVEL,parentId:root,comment:'Trả lời'});
    const reply=String(store.sql.prepare("SELECT id FROM comments WHERE parent_id=?").get(root)?.id);
    await expect(commentsAction(store.db,request('comments','POST'),{action:'create',novelId:NOVEL,parentId:reply,comment:'Tầng hai'})).rejects.toMatchObject({status:404});
    expect((await commentsAction(store.db,request(`comments?novelId=${NOVEL}&parentId=${root}`))).items).toMatchObject([{comment:'Trả lời'}]);
    signIn(store.sql,USER_A);await commentsAction(store.db,request('comments','POST'),{action:'remove',id:root});
    const read=await commentsAction(store.db,request('comments?novelId='+NOVEL));expect(read.items?.[0]).toMatchObject({deleted:true,comment:'Bình luận đã được gỡ.',replyCount:1});
    await expect(commentsAction(store.db,request('comments','POST'),{action:'create',novelId:NOVEL,parentId:root,comment:'Gốc đã gỡ'})).rejects.toMatchObject({status:404});
  });
  it('rejects another author, stale edit; author can undo own removal within five minutes',async()=>{
    await commentsAction(store.db,request('comments','POST'),{action:'create',novelId:NOVEL,comment:'Ban đầu'});const row=store.sql.prepare("SELECT id,updated_at FROM comments").get()!,id=String(row.id);
    signIn(store.sql,USER_B);await expect(commentsAction(store.db,request('comments','POST'),{action:'edit',id,comment:'Khác',updatedAt:row.updated_at})).rejects.toMatchObject({status:404});
    signIn(store.sql,USER_A);await expect(commentsAction(store.db,request('comments','POST'),{action:'edit',id,comment:'Khác',updatedAt:'stale'})).rejects.toMatchObject({status:409});
    await commentsAction(store.db,request('comments','POST'),{action:'edit',id,comment:'Đã sửa',updatedAt:row.updated_at});expect(store.sql.prepare("SELECT comment FROM comments").get()?.comment).toBe('Đã sửa');
    expect((await commentsAction(store.db,request('comments','POST'),{action:'remove',id})).canUndo).toBe(true);
    await commentsAction(store.db,request('comments','POST'),{action:'restore',id});expect(store.sql.prepare("SELECT deleted_at FROM comments").get()?.deleted_at).toBeNull();
    await commentsAction(store.db,request('comments','POST'),{action:'remove',id});store.sql.prepare("UPDATE comments SET deleted_at=?").run(new Date(Date.now()-300001).toISOString());
    await expect(commentsAction(store.db,request('comments','POST'),{action:'restore',id})).rejects.toMatchObject({status:409});
  });
  it('admin moderation cannot be undone by author; mine list is account-private',async()=>{
    await commentsAction(store.db,request('comments','POST'),{action:'create',novelId:NOVEL,comment:'Kiểm duyệt'});const id=String(store.sql.prepare("SELECT id FROM comments").get()?.id);
    signIn(store.sql,USER_B);expect((await commentsAction(store.db,request('comments?mine=1'))).items).toEqual([]);
    store.sql.prepare("UPDATE users SET role='ADMIN' WHERE id=?").run(USER_B);await commentsAction(store.db,request('comments','POST'),{action:'remove',id});
    signIn(store.sql,USER_A);await expect(commentsAction(store.db,request('comments','POST'),{action:'restore',id})).rejects.toMatchObject({status:403});
    await expect(commentsAction(store.db,request('comments?novelId='+NOVEL+'&page=0'))).rejects.toMatchObject({status:400});
  });
});
