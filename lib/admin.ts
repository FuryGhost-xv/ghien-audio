import { chapterManagement } from './admin-chapters';
import {compactStorageSummary} from './compact-data';
import { standardGenres } from './genres';
import { importPreviewNovels, restorePreviewNovels } from './preview-import';
import { currentAccount, AuthError, requireSameOrigin, type Account } from './auth';
import { z } from 'zod';
import type { Novel } from '../components/api';
export type AdminNovel=Novel&{visible:boolean;revision:number};
const homeSchema=z.object({mode:z.enum(['auto','priority','manual']),ids:z.array(z.string().uuid()).max(200)}).strict();
const fields=z.object({title:z.string().trim().min(1).max(300),author:z.string().trim().max(300),alternativeTitle:z.string().trim().max(300).nullable(),description:z.string().max(10000),genres:z.array(z.string().trim().min(1).max(100)).max(30),tags:z.array(z.string().trim().min(1).max(100)).max(50),status:z.enum(['ONGOING','COMPLETED','PAUSED']),audioReleaseStatus:z.enum(['UPCOMING','UPDATING']).optional()}).strict();
export async function requireAdmin(db:D1Database):Promise<Account>{
 const user=await currentAccount(db);if(!user)throw new AuthError('Hãy đăng nhập để tiếp tục.',401);
 if(user.role!=='ADMIN')throw new AuthError('Tài khoản này chưa có quyền quản trị.',403);return user;
}
export async function readHome(db:D1Database,audio:R2Bucket){
 const saved=await db.prepare("SELECT value,revision FROM site_settings WHERE key='home_recent'").first<{value:string;revision:number}>();
 if(saved)return {config:homeSchema.parse(JSON.parse(saved.value)),revision:saved.revision};
 const legacy=await audio.get('settings/home-recent.json');return {config:homeSchema.parse(legacy?await legacy.json():{mode:'auto',ids:[]}),revision:0};
}
export async function saveHome(db:D1Database,raw:unknown,revision:number,actor:string){
 const config=homeSchema.parse(raw);if(new Set(config.ids).size!==config.ids.length)throw new AuthError('Không được chọn trùng truyện.');
 if(config.ids.length){const existing=await db.batch(config.ids.map(id=>db.prepare('SELECT id FROM novels WHERE id=?').bind(id)));if(existing.some(result=>!result.results.length))throw new AuthError('Một truyện đã bị gỡ. Hãy tải lại danh sách.');}
 const now=new Date().toISOString();
 const saved=await db.batch([
 db.prepare("INSERT INTO site_settings(key,value,revision,updated_at) SELECT 'home_recent',?,1,? WHERE (?=0 OR EXISTS (SELECT 1 FROM site_settings WHERE key='home_recent')) ON CONFLICT(key) DO UPDATE SET value=?,revision=site_settings.revision+1,updated_at=? WHERE site_settings.revision=?").bind(JSON.stringify(config),now,revision,JSON.stringify(config),now,revision),
 db.prepare("INSERT INTO admin_audit(id,actor,action,target,details,created_at) SELECT ?,?,'home.save','home_recent',?,? WHERE changes()=1").bind(crypto.randomUUID(),actor,JSON.stringify(config),now)
 ]);
 if(!saved[0].meta.changes)throw new AuthError('Có người vừa thay đổi cấu hình. Hãy tải lại trước khi lưu.',409);
 return {config,revision:revision+1,message:'Đã cập nhật trang chủ.'};
}
export async function bootstrapAdmin(db:D1Database,raw:unknown){
 const input=z.object({email:z.string().trim().email().transform(v=>v.toLowerCase())}).strict().parse(raw);
 const user=await db.prepare('SELECT id,email,role FROM users WHERE email=?').bind(input.email).first<{id:string;email:string;role:string}>();
 if(!user)throw new AuthError('Email này chưa đăng ký tài khoản trên website.',404);
 if(user.role==='ADMIN')return {user,message:'Tài khoản đã có quyền quản trị.'};
 const result=await db.batch([
 db.prepare("UPDATE users SET role='ADMIN' WHERE id=? AND NOT EXISTS (SELECT 1 FROM users WHERE role='ADMIN')").bind(user.id),
 db.prepare("INSERT INTO admin_audit(id,actor,action,target,details,created_at) SELECT ?,'publisher','admin.bootstrap',?,'{}',? WHERE changes()=1").bind(crypto.randomUUID(),user.id,new Date().toISOString())
 ]);
 if(!result[0].meta.changes)throw new AuthError('Đã có quản trị viên. Không thể cấp quyền qua bước khởi tạo.',409);
 return {user:{...user,role:'ADMIN'},message:'Đã cấp quyền quản trị.'};
}
export async function adminAction(db:D1Database,audio:R2Bucket,request:Request,path:string,raw?:unknown){
 const user=await requireAdmin(db),url=new URL(request.url);
 if(!['GET','POST'].includes(request.method))throw new AuthError('Phương thức không được hỗ trợ.',405);
 if(request.method==='POST')requireSameOrigin(request);
 if(path==='admin/preview-import'&&request.method==='POST'){const input=z.object({action:z.enum(['import','restore'])}).strict().parse(raw);return input.action==='import'?importPreviewNovels(db,user.id):restorePreviewNovels(db,user.id);}
 if(path==='admin/dashboard'&&request.method==='GET'){
  const rows=await db.prepare('SELECT data,visible,revision FROM novels ORDER BY json_extract(data,\'$.updatedAt\') DESC,id LIMIT 1000').all<{data:string;visible:number;revision:number}>();
  const totals=await db.prepare('SELECT COUNT(*) AS total,SUM(visible) AS visible FROM novels').first<{total:number;visible:number}>();
  const audit=await db.prepare('SELECT action,target,created_at AS createdAt FROM admin_audit ORDER BY created_at DESC,id DESC LIMIT 20').all();
  return {user,novels:rows.results.map(r=>({...JSON.parse(r.data),visible:Boolean(r.visible),revision:r.revision})),totals,home:await readHome(db,audio),audit:audit.results,storage:await compactStorageSummary(db)};
 }
 if(path==='admin/home'&&request.method==='POST'){
  const input=z.object({config:homeSchema,revision:z.number().int().nonnegative()}).strict().parse(raw);return saveHome(db,input.config,input.revision,user.id);
 }
 const chaptersPath=path.match(/^admin\/novels\/([a-f0-9-]+)\/chapters$/);
 if(chaptersPath)return chapterManagement(db,audio,user,chaptersPath[1],request.method,raw);
 if(path.startsWith('admin/novels/')&&request.method==='POST'){
  const novelId=z.string().uuid().parse(path.slice(13));
  const input=z.object({revision:z.number().int().nonnegative(),visible:z.boolean(),fields,markUpdated:z.boolean().default(false)}).strict().parse(raw);
  const row=await db.prepare('SELECT data,admin_overrides,revision FROM novels WHERE id=?').bind(novelId).first<{data:string;admin_overrides:string;revision:number}>();if(!row)throw new AuthError('Không tìm thấy truyện.',404);
  if(row.revision!==input.revision)throw new AuthError('Truyện vừa được thay đổi. Hãy tải lại trước khi lưu.',409);
  const before=JSON.parse(row.data),overrides=JSON.parse(row.admin_overrides),patch:Record<string,unknown>={};
  const genreRows=await db.prepare('SELECT data FROM novels').all<{data:string}>();
  const allowedGenres=new Set([...standardGenres,...genreRows.results.flatMap(r=>(JSON.parse(r.data).genres||[]) as string[])]);
  if(input.fields.genres.some(g=>!allowedGenres.has(g)))throw new AuthError('Hãy chọn thể loại trong danh sách.');
  input.fields.genres=[...new Set(input.fields.genres)];
  for(const [key,value] of Object.entries(input.fields))if(JSON.stringify(value)!==JSON.stringify(before[key]??(key==='alternativeTitle'?null:undefined)))patch[key]=value;
  const now=new Date().toISOString();if(input.markUpdated)patch.updatedAt=now;
  const after={...before,...patch},merged={...overrides,...patch};
  const saved=await db.batch([
   db.prepare('UPDATE novels SET data=?,admin_overrides=?,visible=?,revision=revision+1 WHERE id=? AND revision=?').bind(JSON.stringify(after),JSON.stringify(merged),input.visible?1:0,novelId,input.revision),
   db.prepare("INSERT INTO admin_audit(id,actor,action,target,details,created_at) SELECT ?,?,'novel.save',?,?,? WHERE changes()=1").bind(crypto.randomUUID(),user.id,novelId,JSON.stringify({before,after,visible:input.visible}),now)
  ]);
  if(!saved[0].meta.changes)throw new AuthError('Truyện vừa được thay đổi. Hãy tải lại trước khi lưu.',409);
  return {novel:{...after,visible:input.visible,revision:input.revision+1},message:'Đã lưu thay đổi.'};
 }
 throw new AuthError('Không tìm thấy chức năng quản trị.',404);
}
