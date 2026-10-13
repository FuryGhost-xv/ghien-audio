import { uploadChapterAudio, readAdminChapterAudio, refreshNovelAudio } from '../../../lib/admin-chapters';
import { commentsAction, profileAction, memberBadgeAction, uploadProfileImage, readProfileImage } from '../../../lib/community';
import { adminAction, bootstrapAdmin, readHome, saveHome, requireAdmin } from '../../../lib/admin';
import { catalogPage } from '../../../lib/catalog-pagination';
import { healthResponse } from '../../../lib/health';
import { readCollections, writeCollection, CollectionError } from '../../../lib/collections';
import { authAction, AuthError, listenerIdentity, requireSameOrigin } from '../../../lib/auth';
import { z } from 'zod';
import { catalogStore, publisherToken } from '../../../lib/catalog-store';
import type { Novel, Chapter } from '../../../components/api';
const id=z.string().uuid();
const coverKey=z.string().regex(/^covers\/[a-f0-9-]+\/[a-f0-9]{64}\.webp$/);
const keySchema=z.string().regex(/^[a-f0-9-]+\/[a-f0-9-]+\/[a-f0-9]{64}\.mp3$/);
const chapterSchema=z.object({id,novelId:id,number:z.number().int().nonnegative(),title:z.string().max(300),status:z.literal('PUBLISHED'),durationSeconds:z.number().positive(),publishedAt:z.string().nullable(),audioKey:keySchema});
const novelSchema=z.object({id,updatedAt:z.string().optional(),title:z.string().min(1).max(300),author:z.string().max(300),alternativeTitle:z.string().nullable().optional(),sourceLanguage:z.string().max(12),description:z.string().max(10000),coverUrl:z.string().max(2000).optional(),genres:z.array(z.string().max(100)).max(30),tags:z.array(z.string().max(100)).max(50),status:z.string().max(30),chapterCount:z.number().int().nonnegative(),totalDurationSeconds:z.number().nonnegative(),listeningCount:z.number().nonnegative(),followers:z.number().nonnegative(),attribution:z.string().max(2000).optional(),voiceName:z.string().max(300).optional()});
class HttpError extends Error {constructor(message:string,readonly status=400){super(message);}}
async function body(request:Request){
 const reader=request.body?.getReader(),chunks:Uint8Array[]=[];let length=0;
 if(reader){try{while(true){const part=await reader.read();if(part.done)break;length+=part.value.byteLength;if(length>400000){await reader.cancel();throw new HttpError('Yêu cầu quá lớn.',413);}chunks.push(part.value);}}finally{reader.releaseLock();}}
 const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 try{return JSON.parse(new TextDecoder().decode(bytes));}catch{throw new HttpError('JSON không hợp lệ.');}
}
async function authorizePublisher(request:Request){
 const secret=publisherToken(),supplied=request.headers.get('authorization')?.replace(/^Bearer /,'')||'';
 const hash=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)))).join(',');
 if(!secret||!supplied||await hash(secret)!==await hash(supplied))throw new HttpError('Không có quyền xuất bản.',401);
}
const novel=(row:{data:string}):Novel=>JSON.parse(row.data);
const chapter=(row:{data:string;audio_key:string}):Chapter=>({...JSON.parse(row.data),audioUrl:'/api/media/'+row.audio_key});
async function handle(request:Request):Promise<Response>{try{
 const url=new URL(request.url),path=url.pathname.slice(5),method=request.method;
 if(path==='health'){
  if(!['GET','HEAD'].includes(method))throw new HttpError('Method not allowed',405);
  return healthResponse(catalogStore,method==='HEAD');
 }
 const {db,audio}=catalogStore();
 if(path.startsWith('sync')){
  await authorizePublisher(request);
  if(path==='sync/admin-bootstrap'&&method==='POST')return Response.json(await bootstrapAdmin(db,await body(request)),{headers:{'Cache-Control':'private, no-store'}});
  if(path==='sync/home' && method==='GET'){
   const {config,revision}=await readHome(db,audio);
   const rows=await db.prepare('SELECT data FROM novels ORDER BY rowid DESC LIMIT 200').all<{data:string}>();
   return Response.json({config,revision,novels:rows.results.map(novel)},{headers:{'Cache-Control':'no-store'}});
  }
  if(path==='sync/home' && method==='POST'){
   const config=z.object({mode:z.enum(['auto','manual','priority']),ids:z.array(id).max(200)}).parse(await body(request));
   if(new Set(config.ids).size!==config.ids.length)throw new HttpError('Không được chọn trùng truyện.');
   for(const novelId of config.ids)if(!(await db.prepare('SELECT id FROM novels WHERE id=?').bind(novelId).first()))throw new HttpError('Truyện chưa được xuất bản.');
   const current=await readHome(db,audio);
   await saveHome(db,config,current.revision,'publisher');
   return Response.json({config,message:'Đã cập nhật mục Truyện mới cập nhật trên website.'});
  }
  if(method==='PUT'&&path.startsWith('sync/covers/')){
   const key=coverKey.parse(path.slice(12)),size=Number(request.headers.get('content-length'));
   if(!Number.isFinite(size)||size<1||size>8*1024*1024||!request.body)throw new HttpError('Ảnh phải nhỏ hơn 8 MB.',413);
   await audio.put(key,request.body,{httpMetadata:{contentType:'image/webp'}});return Response.json({ok:true});
  }
  if(path==='sync/cover'&&method==='POST'){
   const input=z.object({novelId:id,key:coverKey}).parse(await body(request));
   if(!input.key.startsWith('covers/'+input.novelId+'/') || !(await audio.head(input.key)))throw new HttpError('Ảnh không hợp lệ.');
   const result=await db.prepare("UPDATE novels SET data=json_set(data,'$.coverUrl',?),revision=revision+1 WHERE id=?").bind('/api/media/'+input.key,input.novelId).run();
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
   if(input.chapters.some(c=>c.novelId!==input.novel.id||!c.audioKey.startsWith(input.novel.id+'/'+c.id+'/')))throw new HttpError('Chapter mismatch');
   for(const item of input.chapters)if(!(await audio.head(item.audioKey)))throw new HttpError('Audio chưa được tải lên.');
   if(new Set(input.chapters.map(c=>c.id)).size!==input.chapters.length||new Set(input.chapters.map(c=>c.number)).size!==input.chapters.length)throw new HttpError('Danh sách có chương hoặc số chương trùng nhau.',409);
   const managed=await db.prepare("SELECT id,data FROM chapters WHERE novel_id=? AND managed_by='cloud'").bind(input.novel.id).all<{id:string;data:string}>();
   const cloudIds=new Set(managed.results.map(c=>c.id));
   const publishable=input.chapters.filter(c=>!cloudIds.has(c.id));
   if(publishable.some(c=>managed.results.some(saved=>JSON.parse(saved.data).number===c.number)))throw new HttpError('Số chương bị trùng với chương quản lý trên web. Hãy đổi số chương trong local trước khi đồng bộ.',409);
   const keep=input.chapters.map(c=>c.id);
   await db.batch([
    db.prepare("INSERT INTO novels(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=json_patch(excluded.data,json_set(novels.admin_overrides,'$.updatedAt',NULLIF(MAX(COALESCE(json_extract(excluded.data,'$.updatedAt'),''),COALESCE(json_extract(novels.admin_overrides,'$.updatedAt'),''),COALESCE(json_extract(novels.data,'$.updatedAt'),'')),''))),revision=novels.revision+1").bind(input.novel.id,JSON.stringify(input.novel)),
    db.prepare("DELETE FROM chapters WHERE novel_id=? AND managed_by='publisher' AND id NOT IN ("+keep.map(()=>'?').join(',')+')').bind(input.novel.id,...keep),
    ...publishable.map(c=>db.prepare("INSERT INTO chapters(id,novel_id,data,audio_key) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,audio_key=excluded.audio_key,revision=chapters.revision+1 WHERE chapters.managed_by='publisher' AND chapters.novel_id=excluded.novel_id").bind(c.id,c.novelId,JSON.stringify(c),c.audioKey)),
    refreshNovelAudio(db,input.novel.id),
   ]);return Response.json({ok:true,chapters:publishable.length,preservedCloudChapters:managed.results.length});
  }
  if(method==='DELETE'&&path.startsWith('sync/novels/')){const novelId=id.parse(path.slice(12));const deleted=await db.prepare("DELETE FROM novels WHERE id=? AND NOT EXISTS(SELECT 1 FROM chapters WHERE novel_id=? AND managed_by='cloud')").bind(novelId,novelId).run();if(!deleted.meta.changes&&await db.prepare('SELECT id FROM novels WHERE id=?').bind(novelId).first())throw new HttpError('Truyện có chương quản lý trên web. Hãy ẩn truyện trong admin.',409);return Response.json({ok:true});}
  throw new HttpError('Không tìm thấy endpoint.',404);
 }
 const uploadPath=path.match(/^admin\/novels\/([a-f0-9-]+)\/chapters\/([a-f0-9-]+)\/audio$/);
 if(uploadPath){const user=await requireAdmin(db);return Response.json(await uploadChapterAudio(db,audio,request,user,uploadPath[1],uploadPath[2]),{headers:{'Cache-Control':'private, no-store'}});}
 const adminAudioPath=path.match(/^admin\/chapters\/([a-f0-9-]+)\/audio$/);
 if(adminAudioPath&&['GET','HEAD'].includes(method)){await requireAdmin(db);return readAdminChapterAudio(db,audio,request,adminAudioPath[1]);}
 if(path.startsWith('admin/'))return Response.json(await adminAction(db,audio,request,path,method==='POST'?await body(request):undefined),{headers:{'Cache-Control':'private, no-store'}});
 if(!['GET','HEAD','POST'].includes(method))throw new HttpError('Method not allowed',405);
 if(method==='POST'&&request.headers.get('origin')!==url.origin)throw new HttpError('Nguồn yêu cầu không hợp lệ.',403);
 if(path.startsWith('profile/media/')&&['GET','HEAD'].includes(method))return await readProfileImage(db,audio,request,path.slice(14));
 if(path==='profile/avatar'||path==='profile/banner')return Response.json(await uploadProfileImage(db,audio,request,path.endsWith('avatar')?'avatar':'banner'),{headers:{'Cache-Control':'private, no-store'}});
 if(path==='profile/badge')return Response.json(await memberBadgeAction(db,request,method==='POST'?await body(request):undefined),{headers:{'Cache-Control':'private, no-store'}});
 if(path==='profile')return Response.json(await profileAction(db,request,method==='POST'?await body(request):undefined),{headers:{'Cache-Control':'private, no-store'}});
 if(path==='comments')return Response.json(await commentsAction(db,request,method==='POST'?await body(request):undefined),{headers:{'Cache-Control':'private, no-store'}});
 if(path.startsWith('media/')&&['GET','HEAD'].includes(method)){
  const key=path.slice(6);
  if(coverKey.safeParse(key).success){
   if(!(await db.prepare("SELECT id FROM novels WHERE visible=1 AND json_extract(data,'$.coverUrl')=? LIMIT 1").bind('/api/media/'+key).first()))throw new HttpError('Ảnh chưa được xuất bản.',404);
   const object=method==='HEAD'?await audio.head(key):await audio.get(key);if(!object)throw new HttpError('Không tìm thấy ảnh.',404);
   return new Response('body' in object?(object as R2ObjectBody).body:null,{headers:{'Content-Type':'image/webp','Content-Length':String(object.size),'Cache-Control':'public,max-age=60','X-Content-Type-Options':'nosniff'}});
  }
  if(!(await db.prepare("SELECT c.id FROM chapters c JOIN novels n ON n.id=c.novel_id WHERE n.visible=1 AND c.audio_key=? AND json_extract(c.data,'$.status')='PUBLISHED' LIMIT 1").bind(key).first()))throw new HttpError('Audio chưa được xuất bản.',404);
  const object=method==='HEAD'?await audio.head(key):await audio.get(key,{range:request.headers});if(!object)throw new HttpError('Không tìm thấy audio.',404);
  const headers=new Headers({'Content-Type':'audio/mpeg','Accept-Ranges':'bytes','Cache-Control':'private, max-age=60',ETag:object.httpEtag});let status=200,size=object.size;
  const range='range' in object?object.range:undefined;
  if(range&&'offset' in range&&range.offset!==undefined){size=range.length??(object.size-range.offset);headers.set('Content-Range','bytes '+range.offset+'-'+(range.offset+size-1)+'/'+object.size);status=206;}
  headers.set('Content-Length',String(size));return new Response('body' in object?(object as R2ObjectBody).body:null,{status,headers});
 }
 if(path.startsWith('auth/'))return Response.json(await authAction(db,request,path,request.method==='POST'?await body(request):undefined),{headers:{'Cache-Control':'private, no-store'}});
 if(path==='rankings' && method==='GET'){
  const period=z.enum(['day','week','month']).parse(url.searchParams.get('period')||'month');
  const days={day:1,week:7,month:30}[period];
  const since=new Date(Date.now()-days*86400000).toISOString();
  const rows=await db.prepare("SELECT n.data,COUNT(DISTINCT p.listener) AS listeners FROM novels n LEFT JOIN chapters c ON c.novel_id=n.id AND json_extract(c.data,'$.status')='PUBLISHED' LEFT JOIN progress p ON p.chapter_id=c.id AND p.updated_at>=? AND p.position>0 WHERE n.visible=1 GROUP BY n.id ORDER BY listeners DESC,json_extract(n.data,'$.updatedAt') DESC,n.id ASC LIMIT 7").bind(since).all<{data:string;listeners:number}>();
  return Response.json({period,days,items:rows.results.map(r=>({novel:novel(r),listeners:r.listeners}))},{headers:{'Cache-Control':'no-store'}});
 }
 if(path==='catalog/all' && method==='GET'){
  const count=await db.prepare('SELECT COUNT(*) AS total FROM novels WHERE visible=1').first<{total:number}>();
  const paging=catalogPage(count?.total||0,Number(url.searchParams.get('page')||1));
  const rows=await db.prepare("SELECT data FROM novels WHERE visible=1 ORDER BY json_extract(data,'$.updatedAt') DESC, id ASC LIMIT ? OFFSET ?").bind(paging.pageSize,paging.offset).all<{data:string}>();
  return Response.json({...paging,novels:rows.results.map(novel)},{headers:{'Cache-Control':'no-store'}});
 }
 if(path==='catalog'&&method==='GET'){
  const rows=await db.prepare('SELECT data FROM novels WHERE visible=1 ORDER BY rowid DESC LIMIT 200').all<{data:string}>();
  const normalize=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d'),query=normalize(url.searchParams.get('q')||'');
  const {config}=await readHome(db,audio);
  return Response.json({homeRecent:config,novels:rows.results.map(novel).filter(n=>normalize([n.title,n.alternativeTitle,n.author,...n.genres,...n.tags].join(' ')).includes(query))},{headers:{'Cache-Control':'no-store'}});
 }
 if(path.startsWith('novels/')&&method==='GET'){
  const novelId=id.parse(path.slice(7)),row=await db.prepare('SELECT data FROM novels WHERE id=? AND visible=1').bind(novelId).first<{data:string}>();if(!row)throw new HttpError('Không tìm thấy truyện.',404);
  const rows=await db.prepare("SELECT data,audio_key FROM chapters WHERE novel_id=? AND json_extract(data,'$.status')='PUBLISHED' AND audio_key<>''").bind(novelId).all<{data:string;audio_key:string}>();return Response.json({novel:novel(row),chapters:rows.results.map(chapter).sort((a,b)=>a.number-b.number)});
 }
 if(path==='progress'){
  const actor=await listenerIdentity(db);
  if(method==='POST')requireSameOrigin(request);
  if(method==='POST'){
   const input=z.object({chapterId:id,novelId:id,positionSeconds:z.number().finite().nonnegative()}).parse(await body(request));
   const row=await db.prepare("SELECT c.data FROM chapters c JOIN novels n ON n.id=c.novel_id WHERE c.id=? AND c.novel_id=? AND n.visible=1 AND json_extract(c.data,'$.status')='PUBLISHED' AND c.audio_key<>''").bind(input.chapterId,input.novelId).first<{data:string}>();if(!row)throw new HttpError('Chương không còn được xuất bản.',404);
   const position=Math.min(input.positionSeconds,JSON.parse(row.data).durationSeconds);
   await db.prepare('INSERT INTO progress(listener,chapter_id,position,updated_at) VALUES(?,?,?,?) ON CONFLICT(listener,chapter_id) DO UPDATE SET position=excluded.position,updated_at=excluded.updated_at').bind(actor,input.chapterId,position,new Date().toISOString()).run();return Response.json({ok:true});
  }
  const rows=await db.prepare("SELECT n.data AS novel,c.data,c.audio_key,p.position,p.updated_at FROM progress p JOIN chapters c ON c.id=p.chapter_id JOIN novels n ON n.id=c.novel_id WHERE p.listener=? AND n.visible=1 AND json_extract(c.data,'$.status')='PUBLISHED' ORDER BY p.updated_at DESC LIMIT 100").bind(actor).all<{novel:string;data:string;audio_key:string;position:number;updated_at:string}>();
  return Response.json({items:rows.results.map(r=>({novel:JSON.parse(r.novel),chapter:chapter(r),positionSeconds:r.position,durationSeconds:JSON.parse(r.data).durationSeconds,updatedAt:r.updated_at}))},{headers:{'Cache-Control':'private, no-store'}});
 }
 if(path==='collections'){
  const actor=await listenerIdentity(db);
  if(method==='POST')requireSameOrigin(request);
  const data=method==='POST'?await writeCollection(db,actor,await body(request)):await readCollections(db,actor);
  return Response.json(data,{headers:{'Cache-Control':'private, no-store'}});
 }
 if(path==='library'){
  const actor=await listenerIdentity(db);
  if(method==='POST')requireSameOrigin(request);
  if(method==='POST'){
   const input=z.object({novelId:id,kind:z.enum(['favorite','follow']).default('follow'),active:z.boolean()}).parse(await body(request));
   if(!(await db.prepare('SELECT id FROM novels WHERE id=? AND visible=1').bind(input.novelId).first()))throw new HttpError('Không tìm thấy truyện.',404);
   await(input.active?db.prepare('INSERT OR IGNORE INTO library(listener,novel_id,kind) VALUES(?,?,?)'):db.prepare('DELETE FROM library WHERE listener=? AND novel_id=? AND kind=?')).bind(actor,input.novelId,input.kind).run();return Response.json({ok:true});
  }
  const rows=await db.prepare('SELECT n.data,l.kind FROM library l JOIN novels n ON n.id=l.novel_id WHERE l.listener=? AND n.visible=1').bind(actor).all<{data:string;kind:string}>();return Response.json({following:rows.results.filter(r=>r.kind==='follow').map(novel),favorites:rows.results.filter(r=>r.kind==='favorite').map(novel)},{headers:{'Cache-Control':'private, no-store'}});
 }
 throw new HttpError('Không tìm thấy API.',404);
}catch(error){if(request.body&&!request.bodyUsed){const rejected=request.body.getReader();let discarded=0;try{while(true){const part=await rejected.read();if(part.done)break;discarded+=part.value.byteLength;if(discarded>2*1024*1024){await rejected.cancel();break;}}}catch{}finally{rejected.releaseLock();}}const status=error instanceof HttpError || error instanceof CollectionError || error instanceof AuthError?error.status:error instanceof z.ZodError?400:503;if(status===503)console.error('catalog.request_failed',error instanceof Error?error.message:'Unknown');return Response.json({error:{message:status===503&&!(error instanceof AuthError)?'Thư viện tạm thời chưa sẵn sàng. Vui lòng thử lại.':error instanceof Error?error.message:'Yêu cầu không hợp lệ.'}},{status,headers:{'Cache-Control':'no-store'}});}}
export const GET=handle;export const POST=handle;export const PUT=handle;export const DELETE=handle;export const HEAD=handle;
