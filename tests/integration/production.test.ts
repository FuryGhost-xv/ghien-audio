import {afterEach,beforeEach,describe,expect,it} from 'vitest';
import {requireAdmin} from '../../features/admin/server/admin';
import {productionAction,listProduction,readProductionAudio} from '../../features/production/server/studio';
import {createBucket,createDatabase,NOVEL,seedNovel,seedUser,signIn,USER_A} from '../support/storage';
import {request} from '../support/runtime';

let store:ReturnType<typeof createDatabase>,storage:ReturnType<typeof createBucket>;
beforeEach(()=>{store=createDatabase();storage=createBucket();seedNovel(store.sql);seedUser(store.sql,USER_A,'ADMIN');signIn(store.sql);});afterEach(()=>store.close());
const fetcher:typeof fetch=async input=>String(input).endsWith('/responses')?new Response(JSON.stringify({output_text:'Bản dịch tiếng Việt.'}),{headers:{'content-type':'application/json'}}):new Response(new Uint8Array(48000),{headers:{'content-type':'application/octet-stream'}});

describe('I-PRODUCTION: dịch, tạo giọng và phát hành online',()=>{
 it('lưu từng bước, ghép WAV rồi phát hành bằng hệ thống chương hiện có',async()=>{const user=await requireAdmin(store.db),created=await productionAction(store.db,storage.bucket,user,{action:'create',novelId:NOVEL,chapterNumber:2,title:'Chương trực tuyến',sourceLanguage:'Tiếng Trung',sourceText:'Nội dung nguồn cần dịch.'},{apiKey:'qa',fetcher});expect(created.project.totalChunks).toBe(1);
  await productionAction(store.db,storage.bucket,user,{action:'translate_next',projectId:created.project.id},{apiKey:'qa',fetcher});const translated=await productionAction(store.db,storage.bucket,user,{action:'translate_next',projectId:created.project.id},{apiKey:'qa',fetcher});expect(translated.project.status).toBe('TRANSLATED');expect(translated.project.translatedText).toBe('Bản dịch tiếng Việt.');
  const prepared=await productionAction(store.db,storage.bucket,user,{action:'prepare_audio',projectId:created.project.id,translatedText:'Bản dịch đã biên tập.',voice:'marin',voiceInstructions:'Đọc rõ.'},{apiKey:'qa',fetcher});expect(prepared.project.totalParts).toBe(1);
  await productionAction(store.db,storage.bucket,user,{action:'voice_next',projectId:created.project.id},{apiKey:'qa',fetcher});const ready=await productionAction(store.db,storage.bucket,user,{action:'voice_next',projectId:created.project.id},{apiKey:'qa',fetcher});expect(ready.project).toMatchObject({status:'AUDIO_READY',audioReady:true,durationSeconds:1});
  const preview=await readProductionAudio(store.db,storage.bucket,request('admin/production/audio','GET',undefined,{range:'bytes=0-43'}),created.project.id);expect(preview.status).toBe(206);expect(preview.headers.get('content-type')).toBe('audio/wav');
  expect([...storage.objects.keys()].filter(key=>key.startsWith('production/'))).toEqual([]);
  const published=await productionAction(store.db,storage.bucket,user,{action:'publish',projectId:created.project.id},{apiKey:'qa',fetcher});expect(published.project.status).toBe('PUBLISHED');expect(store.sql.prepare('SELECT audio_key FROM chapters WHERE id=?').get(created.project.chapterId)?.audio_key).toMatch(/\.wav$/);const listed=await listProduction(store.db),projects='projects' in listed?listed.projects||[]:[];expect(projects).toHaveLength(1);expect('sourceText' in projects[0]!).toBe(false);
 });
 it('không gọi mạng khi thiếu khóa và ghi lại lỗi để tiếp tục sau',async()=>{const user=await requireAdmin(store.db),created=await productionAction(store.db,storage.bucket,user,{action:'create',novelId:NOVEL,chapterNumber:3,title:'Thiếu cấu hình',sourceLanguage:'Tiếng Anh',sourceText:'Source text.'},{});await expect(productionAction(store.db,storage.bucket,user,{action:'translate_next',projectId:created.project.id},{})).rejects.toThrow('Chưa cấu hình');expect((await listProduction(store.db,created.project.id)).project).toMatchObject({status:'FAILED',translatedChunks:0});});
});
