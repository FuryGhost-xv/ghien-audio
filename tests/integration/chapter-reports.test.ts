import {afterEach,beforeEach,describe,expect,it} from 'vitest';
import {submitChapterReport,adminChapterReports} from '../../features/chapter-reports/server/reports';
import {adminAction} from '../../features/admin/server/admin';
import {chapterReportRoutes} from '../../features/chapter-reports/server/routes';
import {createDatabase,createBucket,seedNovel,seedChapter,seedUser,signIn,CHAPTER,NOVEL,OTHER_NOVEL} from '../support/storage';
import {request,runtime} from '../support/runtime';
let store:ReturnType<typeof createDatabase>;
const input={chapterId:CHAPTER,reason:'NO_SOUND',details:'Ngắt ở phút 12:30'};
const post=()=>request('chapter-reports','POST');
const count=()=>store.sql.prepare('SELECT COUNT(*) AS n FROM chapter_reports').get()!.n;
beforeEach(()=>{store=createDatabase();seedNovel(store.sql);seedChapter(store.sql);seedUser(store.sql);signIn(store.sql);});
afterEach(()=>store.close());
describe('Chapter reports: atomic bounded storage and moderation',()=>{
 it('stores the first three and returns identical success with zero DB changes on the fourth',async()=>{
  const first=await submitChapterReport(store.db,post(),input);
  await submitChapterReport(store.db,post(),input);await submitChapterReport(store.db,post(),input);
  const before=store.sql.prepare('SELECT total_changes() AS n').get()!.n;
  expect(await submitChapterReport(store.db,post(),{...input,details:'fourth discarded'})).toEqual(first);
  expect(count()).toBe(3);expect(store.sql.prepare('SELECT total_changes() AS n').get()!.n).toBe(before);
  expect(store.sql.prepare('SELECT slot FROM chapter_reports ORDER BY slot').all()).toEqual([{slot:1},{slot:2},{slot:3}]);
 });
 it('caps 30 parallel submissions at three rows',async()=>{
  const results=await Promise.all(Array.from({length:30},()=>submitChapterReport(store.db,post(),input)));
  expect(count()).toBe(3);expect(results.every(result=>result.message===results[0].message)).toBe(true);
 });
 it('enforces the cap in SQL even if a caller bypasses the service',async()=>{
  await submitChapterReport(store.db,post(),input);
  const insert=store.sql.prepare("INSERT INTO chapter_reports(chapter_id,slot,reason,created_at) VALUES(?,?,'OTHER','now')");
  for(const slot of [0,4,1.5,-1])expect(()=>insert.run(CHAPTER,slot)).toThrow();
  expect(()=>insert.run(CHAPTER,1)).toThrow();expect(count()).toBe(1);
 });
 it('does not release slots when resolved or when the reporter is deleted',async()=>{
  await Promise.all(Array.from({length:3},()=>submitChapterReport(store.db,post(),input)));
  await adminChapterReports(store.db,request('admin/chapter-reports','POST'),{chapterId:CHAPTER,slot:1,resolved:true});
  await submitChapterReport(store.db,post(),input);expect(count()).toBe(3);
  store.sql.exec('DELETE FROM users');expect(count()).toBe(3);
  expect(store.sql.prepare('SELECT reporter_id FROM chapter_reports').all().every(row=>row.reporter_id===null)).toBe(true);
  store.sql.prepare('DELETE FROM chapters WHERE id=?').run(CHAPTER);expect(count()).toBe(0);
 });
 it('keeps limits separate by chapter, supports chapter zero and upcoming chapters',async()=>{
  const zero='20000000-0000-4000-8000-000000000003';seedChapter(store.sql,zero,NOVEL,'UPCOMING','',0);
  await Promise.all(Array.from({length:4},()=>submitChapterReport(store.db,post(),input)));
  await submitChapterReport(store.db,post(),{...input,chapterId:zero});expect(count()).toBe(4);
 });
 it('requires login, same origin, valid reason, UUID and bounded details',async()=>{
  runtime.cookies.clear();await expect(submitChapterReport(store.db,post(),input)).rejects.toMatchObject({status:401});signIn(store.sql);
  await expect(submitChapterReport(store.db,request('chapter-reports','POST',undefined,{origin:'https://other.invalid'}),input)).rejects.toMatchObject({status:403});
  for(const invalid of [{...input,chapterId:'bad'},{...input,reason:'INVENTED'},{...input,details:'a'.repeat(501)},{...input,slot:4}])await expect(submitChapterReport(store.db,post(),invalid)).rejects.toThrow();
  expect(count()).toBe(0);
 });
 it('rejects draft, hidden and nonexistent chapters',async()=>{
  store.sql.prepare("UPDATE chapters SET data=json_set(data,'$.status','DRAFT') WHERE id=?").run(CHAPTER);
  await expect(submitChapterReport(store.db,post(),input)).rejects.toMatchObject({status:404});
  store.sql.prepare("UPDATE chapters SET data=json_set(data,'$.status','UPCOMING') WHERE id=?").run(CHAPTER);
  store.sql.exec('UPDATE novels SET visible=0');await expect(submitChapterReport(store.db,post(),input)).rejects.toMatchObject({status:404});
  await expect(submitChapterReport(store.db,post(),{...input,chapterId:OTHER_NOVEL})).rejects.toMatchObject({status:404});expect(count()).toBe(0);
 });
 it('protects admin reads/updates and allows resolution with reopening',async()=>{
  const bucket=createBucket().bucket;await submitChapterReport(store.db,post(),input);
  await expect(adminAction(store.db,bucket,request('admin/chapter-reports'),'admin/chapter-reports')).rejects.toMatchObject({status:403});
  await expect(adminAction(store.db,bucket,request('admin/chapter-reports','POST'),'admin/chapter-reports',{chapterId:CHAPTER,slot:1,resolved:true})).rejects.toMatchObject({status:403});
  store.sql.exec("UPDATE users SET role='ADMIN'");
  const list=await adminAction(store.db,bucket,request('admin/chapter-reports'),'admin/chapter-reports');expect(list).toMatchObject({total:1,pending:1,items:[{chapterId:CHAPTER,slot:1,details:input.details,chapterNumber:1}]});
  await expect(adminAction(store.db,bucket,request('admin/chapter-reports','POST',undefined,{origin:'https://other.invalid'}),'admin/chapter-reports',{chapterId:CHAPTER,slot:1,resolved:true})).rejects.toMatchObject({status:403});
  for(const resolved of [true,false]){
   await adminAction(store.db,bucket,request('admin/chapter-reports','POST'),'admin/chapter-reports',{chapterId:CHAPTER,slot:1,resolved});
   expect(await adminChapterReports(store.db,request('admin/chapter-reports'))).toMatchObject({total:resolved?0:1,pending:resolved?0:1});
   expect(await adminChapterReports(store.db,request('admin/chapter-reports?status=resolved'))).toMatchObject({total:resolved?1:0});
  }
 });
 it('paginates 20 reports and validates moderation filters and missing rows',async()=>{
  for(let i=1;i<=9;i++){const id='20000000-0000-4000-8000-'+String(i+10).padStart(12,'0');seedChapter(store.sql,id,NOVEL,'UPCOMING','',i+1);for(let n=0;n<3;n++)await submitChapterReport(store.db,post(),{...input,chapterId:id});}
  const first=await adminChapterReports(store.db,request('admin/chapter-reports'));expect(first).toMatchObject({total:27,pages:2,page:1});expect('items' in first&&first.items).toHaveLength(20);
  const second=await adminChapterReports(store.db,request('admin/chapter-reports?page=99'));expect(second).toMatchObject({page:2});expect('items' in second&&second.items).toHaveLength(7);
  for(const query of ['status=bad','page=0','page=1.5'])await expect(adminChapterReports(store.db,request('admin/chapter-reports?'+query))).rejects.toThrow();
  await expect(adminChapterReports(store.db,request('admin/chapter-reports','POST'),{chapterId:CHAPTER,slot:1,resolved:true})).rejects.toMatchObject({status:404});
 });
 it('routes JSON submissions with no-store and rejects unsupported methods',async()=>{
  const req=request('chapter-reports','POST',input);
  const response=await chapterReportRoutes({request:req,url:new URL(req.url),path:'chapter-reports',method:'POST',db:store.db,audio:createBucket().bucket});
  expect(response?.status).toBe(200);expect(response?.headers.get('cache-control')).toContain('no-store');expect(count()).toBe(1);
  await expect(submitChapterReport(store.db,request('chapter-reports'),input)).rejects.toMatchObject({status:405});
 });
});
