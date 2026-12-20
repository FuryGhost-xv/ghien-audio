import { adminChapterReports } from '../../chapter-reports/server/reports';
import { readContactSettings, saveContactSettings } from '../../contact/server/contact-settings';
import { homeSchema, readHome, saveHome } from '../../catalog/server/home-config';
import { chapterManagement } from './admin-chapters';
import { compactStorageSummary } from '../../../db/compact-data';
import { standardGenres } from '../../catalog/domain/genres';
import { AuthError, requireSameOrigin } from '../../accounts/server/auth';
import { type Account } from '../../accounts/types';
import { ensureNovelOwners, requireNovelEditor, requireStaff } from './access';
import { manageAccounts } from './admin-users';
import { readAdminAudit } from './audit';
import { auditChange } from '../../../server/admin-audit';
import { z } from 'zod';
const fields=z.object({title:z.string().trim().min(1).max(300),author:z.string().trim().max(300),alternativeTitle:z.string().trim().max(300).nullable(),description:z.string().max(10000),genres:z.array(z.string().trim().min(1).max(100)).max(30),tags:z.array(z.string().trim().min(1).max(100)).max(50),status:z.enum(['ONGOING','COMPLETED','PAUSED']),audioReleaseStatus:z.enum(['UPCOMING','UPDATING']).optional()}).strict();
const newNovel=z.object({title:z.string().trim().min(1).max(300),author:z.string().trim().max(300),sourceLanguage:z.string().trim().min(1).max(100)}).strict();
export function requireAdmin(db:D1Database):Promise<Account>{return requireStaff(db,true);}
export async function bootstrapAdmin(db:D1Database,raw:unknown,request?:Request){
 const input=z.object({email:z.string().trim().email().transform(v=>v.toLowerCase())}).strict().parse(raw);
 const user=await db.prepare('SELECT id,email,role FROM users WHERE email=?').bind(input.email).first<{id:string;email:string;role:string}>();
 if(!user)throw new AuthError('Email này chưa đăng ký tài khoản trên website.',404);
 if(user.role==='ADMIN')return {user,message:'Tài khoản đã có quyền quản trị.'};
 const result=await db.batch([
 db.prepare("UPDATE users SET role='ADMIN' WHERE id=? AND NOT EXISTS (SELECT 1 FROM users WHERE role='ADMIN')").bind(user.id),
 auditChange(db,'publisher','admin.bootstrap',user.id,{before:user.role,after:'ADMIN'},new Date().toISOString(),request)
 ]);
 if(!result[0].meta.changes)throw new AuthError('Đã có quản trị viên. Không thể cấp quyền qua bước khởi tạo.',409);
 return {user:{...user,role:'ADMIN'},message:'Đã cấp quyền quản trị.'};
}
export async function adminAction(db:D1Database,audio:R2Bucket,request:Request,path:string,raw?:unknown){
 const chaptersPath=path.match(/^admin\/novels\/([a-f0-9-]+)\/chapters$/);
 const novelPath=path.match(/^admin\/novels\/([a-f0-9-]+)$/);
 const staffPath=path==='admin/dashboard'||path==='admin/novels'||chaptersPath||novelPath;
 const user=await requireStaff(db,!staffPath);
 const isAdmin=user.role==='ADMIN';
 if(!['GET','POST'].includes(request.method))throw new AuthError('Phương thức không được hỗ trợ.',405);
 if(request.method==='POST')requireSameOrigin(request);
 if(path==='admin/audit'&&request.method==='GET')return readAdminAudit(db,request);
 if(path==='admin/contact')return request.method==='GET'?readContactSettings(db):saveContactSettings(db,raw,user.id,request);
 if(path==='admin/users')return manageAccounts(db,user,request,raw);
 if(path==='admin/users/grant-admin'&&request.method==='POST'){
  const input=z.object({email:z.string().trim().email().max(254).transform(value=>value.toLowerCase())}).strict().parse(raw);
  const target=await db.prepare('SELECT id,email,role FROM users WHERE email=?').bind(input.email).first<{id:string;email:string;role:string}>();
  if(!target)throw new AuthError('Email này chưa đăng ký tài khoản trên website.',404);
  if(target.role==='ADMIN')return {user:target,message:'Tài khoản đã có quyền quản trị.'};
  const saved=await db.batch([
   db.prepare("UPDATE users SET role='ADMIN' WHERE id=? AND role=? AND EXISTS (SELECT 1 FROM users WHERE id=? AND role='ADMIN')").bind(target.id,target.role,user.id),
   auditChange(db,user.id,'admin.grant',target.id,{before:target.role,after:'ADMIN'},new Date().toISOString(),request),
   db.prepare('SELECT id,email,role FROM users WHERE id=?').bind(target.id),
  ]);
  const granted=saved[2].results[0] as {id:string;email:string;role:string}|undefined;
  if(!granted)throw new AuthError('Email này chưa đăng ký tài khoản trên website.',404);
  if(granted.role!=='ADMIN')throw new AuthError('Chưa thể cấp quyền quản trị cho tài khoản này.',409);
  return {user:granted,message:saved[0].meta.changes?'Đã cấp quyền quản trị.':'Tài khoản đã có quyền quản trị.'};
 }
 if(path==='admin/chapter-reports')return adminChapterReports(db,request,raw,user.id);
 if(path==='admin/dashboard'&&request.method==='GET'){
  if(!isAdmin){
   await ensureNovelOwners(db);
   const rows=await db.prepare("SELECT data,status AS visible,revision FROM novels WHERE owner_id=? AND deleted_at IS NULL ORDER BY json_extract(data,'$.updatedAt') DESC,id").bind(user.id).all<{data:string;visible:number;revision:number}>();
   const novels=rows.results.map(r=>({...JSON.parse(r.data),visible:Boolean(r.visible),revision:r.revision}));
   return {user,novels,totals:{total:novels.length,visible:novels.filter(n=>n.visible).length},home:null,audit:[]};
  }
  const [rows,counts,audit]=await db.batch([
   db.prepare("SELECT data,status AS visible,revision,deleted_at FROM novels ORDER BY deleted_at IS NOT NULL,json_extract(data,'$.updatedAt') DESC,id"),
   db.prepare('SELECT COUNT(*) AS total,SUM(status) AS visible FROM novels WHERE deleted_at IS NULL'),
   db.prepare('SELECT action,target,created_at AS createdAt FROM admin_audit ORDER BY created_at DESC,id DESC LIMIT 20'),
  ]);
  const totals=(counts.results[0] as {total:number;visible:number|null}|undefined)??null;
  return {user,novels:(rows.results as {data:string;visible:number;revision:number;deleted_at:string|null}[]).map(r=>({...JSON.parse(r.data),visible:Boolean(r.visible),revision:r.revision,deletedAt:r.deleted_at})),totals,home:await readHome(db,audio),audit:audit.results,storage:await compactStorageSummary(db)};
 }
 if(path==='admin/home'&&request.method==='POST'){
  const input=z.object({config:homeSchema,revision:z.number().int().nonnegative()}).strict().parse(raw);return saveHome(db,input.config,input.revision,user.id,request);
 }
 if(path==='admin/novels'&&request.method==='POST'){
  const input=newNovel.parse(raw),id=crypto.randomUUID(),now=new Date().toISOString();
  const data={id,title:input.title,alternativeTitle:null,author:input.author,sourceLanguage:input.sourceLanguage,description:'',coverUrl:null,backgroundUrl:null,genres:[],tags:[],status:'ONGOING',audioReleaseStatus:'UPCOMING',chapterCount:0,audioChapterCount:0,totalDurationSeconds:0,listeningCount:0,followers:0,rightsStatus:'UNVERIFIED',voiceName:null,defaultVoiceId:null,updatedAt:now};
  await db.batch([
   db.prepare('INSERT INTO novels(id,data,status,revision,owner_id) VALUES(?,?,0,0,?)').bind(id,JSON.stringify(data),user.id),
   auditChange(db,user.id,'novel.create',id,{after:{...data,visible:false}},now,request)
  ]);
  return {novel:{...data,visible:false,revision:0},message:'Đã tạo truyện mới.'};
 }
 if(chaptersPath)return chapterManagement(db,audio,user,chaptersPath[1],request.method,raw,request);
 const trashPath=path.match(/^admin\/novels\/([a-f0-9-]+)\/trash$/);
 if(trashPath&&request.method==='POST'){
  const novelId=z.string().uuid().parse(trashPath[1]);
  const input=z.object({revision:z.number().int().nonnegative(),deleted:z.boolean()}).strict().parse(raw);
  const now=new Date().toISOString();
  const [updated]=await db.batch([
   db.prepare(`UPDATE novels SET status=0,deleted_at=?,revision=revision+1 WHERE id=? AND revision=?
    AND (deleted_at IS NOT NULL)<>? AND EXISTS (SELECT 1 FROM users WHERE id=? AND role='ADMIN')`)
    .bind(input.deleted?now:null,novelId,input.revision,Number(input.deleted),user.id),
   auditChange(db,user.id,input.deleted?'novel.trash':'novel.restore',novelId,{before:{trashed:!input.deleted},after:{trashed:input.deleted,visible:false}},now,request),
  ]);
  if(!updated.meta.changes)throw new AuthError('Truyện vừa thay đổi hoặc không còn quyền. Hãy tải lại danh sách.',409);
  return {message:input.deleted?'Đã chuyển truyện vào thùng rác.':'Đã khôi phục truyện ở trạng thái ẩn.'};
 }
 if(novelPath&&request.method==='POST'){
  const novelId=z.string().uuid().parse(novelPath[1]);
  const input=z.object({revision:z.number().int().nonnegative(),visible:z.boolean(),fields,markUpdated:z.boolean().default(false)}).strict().parse(raw);
  const row=await requireNovelEditor(db,user,novelId);
  if(row.revision!==input.revision)throw new AuthError('Truyện vừa được thay đổi. Hãy tải lại trước khi lưu.',409);
  const before=JSON.parse(row.data),patch:Record<string,unknown>={};
  const allowedGenres=new Set(standardGenres);
  if(input.fields.genres.some(g=>!allowedGenres.has(g))){
   const genreRows=await db.prepare("SELECT json_quote(json_extract(data,'$.genres')) AS genres FROM novels").all<{genres:string}>();
   const storedGenres=genreRows.results.flatMap(row=>JSON.parse(row.genres)||[]);
   for(const genre of storedGenres)allowedGenres.add(genre);
  }
  if(input.fields.genres.some(g=>!allowedGenres.has(g)))throw new AuthError('Hãy chọn thể loại trong danh sách.');
  input.fields.genres=[...new Set(input.fields.genres)];
  for(const [key,value] of Object.entries(input.fields))if(JSON.stringify(value)!==JSON.stringify(before[key]??(key==='alternativeTitle'?null:undefined)))patch[key]=value;
  const now=new Date().toISOString();if(input.markUpdated)patch.updatedAt=now;
  // Patch the current database JSON so a concurrent listen cannot be overwritten by this earlier read.
  const entries = Object.entries(patch);
  const setters = entries.map(() => '?,json(?)').join(',');
  const values = entries.flatMap(([key, value]) => ['$.' + key, JSON.stringify(value)]);
  const changedBefore = Object.fromEntries(entries.map(([key]) => [key, before[key] ?? null]));
  const changedAfter = { ...patch };
  if (Boolean(row.visible) !== input.visible) {
   changedBefore.visible = Boolean(row.visible);
   changedAfter.visible = input.visible;
  }
  const saved=await db.batch([
   db.prepare(`UPDATE novels SET
    data=${entries.length ? `json_set(data,${setters})` : 'data'},
    admin_overrides=${entries.length ? `json_set(admin_overrides,${setters})` : 'admin_overrides'},
    status=?,revision=revision+1 WHERE id=? AND revision=? AND deleted_at IS NULL`).bind(...values,...values,input.visible?1:0,novelId,input.revision),
   auditChange(db,user.id,'novel.save',novelId,{before:changedBefore,after:changedAfter},now,request),
   db.prepare('SELECT data,status AS visible,revision FROM novels WHERE id=?').bind(novelId),
  ]);
  if(!saved[0].meta.changes)throw new AuthError('Truyện vừa được thay đổi. Hãy tải lại trước khi lưu.',409);
  const current=saved[2].results[0] as {data:string;visible:number;revision:number};
  return {novel:{...JSON.parse(current.data),visible:Boolean(current.visible),revision:current.revision},message:'Đã lưu thay đổi.'};
 }
 throw new AuthError('Không tìm thấy chức năng quản trị.',404);
}
