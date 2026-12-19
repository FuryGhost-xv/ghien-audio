import { z } from 'zod';
import { publisherToken } from './token';
import { bootstrapAdmin } from '../../admin/server/admin';
import { readHome, saveHome } from '../../catalog/server/home-config';
import { refreshNovelAudio } from '../../admin/server/admin-chapters';
import { coverKey, coverContentType, audioKey as keySchema } from '../../novels/domain/media-keys';
import { novel } from '../../novels/server/serialization';
import { chapterSchema, novelSchema } from './schemas';
import { HttpError, id, readJsonBody as body } from '../../../server/http';
import type { ApiContext } from '../../../server/api-context';

async function authorizePublisher(request:Request){
 const secret=publisherToken(),supplied=request.headers.get('authorization')?.replace(/^Bearer /,'')||'';
 const hash=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)))).join(',');
 if(!secret||!supplied||await hash(secret)!==await hash(supplied))throw new HttpError('Không có quyền xuất bản.',401);
}

/** Keep endpoint validation and queries within the owning feature. */
export async function publishingRoutes(context: ApiContext): Promise<Response | undefined> {
  const { request, path, method, db, audio } = context;
  if(path.startsWith('sync')){
  await authorizePublisher(request);
  if(path==='sync/admin-bootstrap'&&method==='POST')return Response.json(await bootstrapAdmin(db,await body(request),request),{headers:{'Cache-Control':'private, no-store'}});
  if(path==='sync/home' && method==='GET'){
   const {config,revision}=await readHome(db,audio);
   const rows=await db.prepare("SELECT data FROM novels ORDER BY rowid DESC LIMIT 200").all<{data:string}>();
   return Response.json({config,revision,novels:rows.results.map(novel)},{headers:{'Cache-Control':'no-store'}});
  }
  if(path==='sync/home' && method==='POST'){
   const config=z.object({mode:z.enum(['auto','manual','priority']),ids:z.array(id).max(200)}).parse(await body(request));
   if(new Set(config.ids).size!==config.ids.length)throw new HttpError('Không được chọn trùng truyện.');
   for(const novelId of config.ids)if(!(await db.prepare("SELECT id FROM novels WHERE id=?").bind(novelId).first()))throw new HttpError('Truyện chưa được xuất bản.');
   const current=await readHome(db,audio);
   await saveHome(db,config,current.revision,'publisher',request);
   return Response.json({config,message:'Đã cập nhật mục Truyện mới cập nhật trên website.'});
  }
  if(method==='PUT'&&path.startsWith('sync/covers/')){
   const key=coverKey.parse(path.slice(12)),size=Number(request.headers.get('content-length'));
   if(!Number.isFinite(size)||size<1||size>8*1024*1024||!request.body)throw new HttpError('Ảnh phải nhỏ hơn 8 MB.',413);
   await audio.put(key,request.body,{httpMetadata:{contentType:coverContentType(key)}});return Response.json({ok:true});
  }
  if(path==='sync/cover'&&method==='POST'){
   const input=z.object({novelId:id,key:coverKey}).parse(await body(request));
   if(!input.key.startsWith('covers/'+input.novelId+'/') || !(await audio.head(input.key)))throw new HttpError('Ảnh không hợp lệ.');
   const result=await db.prepare("UPDATE novels SET data=json_set(data,'$.coverUrl',CASE WHEN json_type(admin_overrides,'$.coverUrl') IS NULL THEN ? ELSE json_extract(admin_overrides,'$.coverUrl') END),revision=revision+1 WHERE id=?").bind('/api/media/'+input.key,input.novelId).run();
   if(!result.meta.changes)throw new HttpError('Truyện chưa được đồng bộ.',404);
   return Response.json({ok:true});
  }
  if(method==='PUT'&&path.startsWith('sync/audio/')){
   const key=keySchema.parse(path.slice(11)),size=Number(request.headers.get('content-length'));
   if(!Number.isFinite(size)||size<1||size>50*1024*1024||!request.body)throw new HttpError('Audio phải nhỏ hơn 50 MB.',413);
   await audio.put(key,request.body,{httpMetadata:{contentType:'audio/mpeg'}});return Response.json({ok:true});
  }
  if(path==='sync'&&method==='POST'){
   const input=z.object({novel:novelSchema,chapters:z.array(chapterSchema).min(1).max(80)}).parse(await body(request));
   if(await db.prepare('SELECT id FROM novels WHERE id=? AND deleted_at IS NOT NULL').bind(input.novel.id).first())throw new HttpError('Truyện đang trong thùng rác.',409);
   if(input.chapters.some(c=>c.novelId!==input.novel.id||!c.audioKey.startsWith(input.novel.id+'/'+c.id+'/')))throw new HttpError('Chapter mismatch');
   for(const item of input.chapters)if(!(await audio.head(item.audioKey)))throw new HttpError('Audio chưa được tải lên.');
   if(new Set(input.chapters.map(c=>c.id)).size!==input.chapters.length||new Set(input.chapters.map(c=>c.number)).size!==input.chapters.length)throw new HttpError('Danh sách có chương hoặc số chương trùng nhau.',409);
   const managed=await db.prepare("SELECT id,data FROM chapters WHERE novel_id=? AND managed_by='cloud'").bind(input.novel.id).all<{id:string;data:string}>();
   const cloudIds=new Set(managed.results.map(c=>c.id));
   const publishable=input.chapters.filter(c=>!cloudIds.has(c.id));
   if(publishable.some(c=>managed.results.some(saved=>JSON.parse(saved.data).number===c.number)))throw new HttpError('Số chương bị trùng với chương quản lý trên web. Hãy đổi số chương trong local trước khi đồng bộ.',409);
   const keep=input.chapters.map(c=>c.id);
   // Only incoming metadata can change here; website counters and unrelated fields stay in the current row.
   const metadataKeys=(['title','author','alternativeTitle','sourceLanguage','description','coverUrl','genres','tags','status','attribution','voiceName'] as const).filter(key=>input.novel[key]!==undefined);
   const metadataUpdates=metadataKeys.map(key=>{
    const path=`$.${key}`;
    const value=`CASE WHEN json_type(novels.admin_overrides,'${path}') IS NULL THEN json_extract(excluded.data,'${path}') ELSE json_extract(novels.admin_overrides,'${path}') END`;
    return `'${path}',${key==='genres'||key==='tags'?`json(${value})`:value}`;
   }).join(',');
   const initialNovel={...input.novel,chapterCount:0,totalDurationSeconds:0,listeningCount:0,followers:0};
   await db.batch([
    db.prepare(`INSERT INTO novels(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=json_set(novels.data,${metadataUpdates},'$.updatedAt',NULLIF(MAX(COALESCE(json_extract(excluded.data,'$.updatedAt'),''),COALESCE(json_extract(novels.admin_overrides,'$.updatedAt'),''),COALESCE(json_extract(novels.data,'$.updatedAt'),'')),'')),revision=novels.revision+1`).bind(input.novel.id,JSON.stringify(initialNovel)),
    db.prepare("DELETE FROM chapters WHERE novel_id=? AND managed_by='publisher' AND id NOT IN ("+keep.map(()=>'?').join(',')+')').bind(input.novel.id,...keep),
    ...publishable.map(c=>db.prepare("INSERT INTO chapters(id,novel_id,data,audio_key) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,audio_key=excluded.audio_key,revision=chapters.revision+1 WHERE chapters.managed_by='publisher' AND chapters.novel_id=excluded.novel_id").bind(c.id,c.novelId,JSON.stringify(c),c.audioKey)),
    refreshNovelAudio(db,input.novel.id),
   ]);return Response.json({ok:true,chapters:publishable.length,preservedCloudChapters:managed.results.length});
  }
  if(method==='DELETE'&&path.startsWith('sync/novels/')){const novelId=id.parse(path.slice(12));const deleted=await db.prepare("DELETE FROM novels WHERE id=? AND deleted_at IS NULL AND owner_id IS NULL AND NOT EXISTS(SELECT 1 FROM chapters WHERE novel_id=? AND managed_by='cloud')").bind(novelId,novelId).run();if(!deleted.meta.changes&&await db.prepare("SELECT id FROM novels WHERE id=?").bind(novelId).first())throw new HttpError('Truyện được quản lý trên web. Hãy dùng trang quản trị.',409);return Response.json({ok:true});}
  throw new HttpError('Không tìm thấy endpoint.',404);
 }
}
