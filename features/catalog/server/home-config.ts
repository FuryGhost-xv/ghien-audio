import { z } from 'zod';
import { AuthError } from '../../accounts/server/auth-error';
import { auditChange } from '../../../server/admin-audit';

export const homeSchema=z.object({mode:z.enum(['auto','priority','manual']),ids:z.array(z.string().uuid()).max(200)}).strict();

export async function readHome(db:D1Database,audio:R2Bucket){
 const saved=await db.prepare("SELECT value,revision FROM site_settings WHERE key='home_recent'").first<{value:string;revision:number}>();
 if(saved)return {config:homeSchema.parse(JSON.parse(saved.value)),revision:saved.revision};
 const legacy=await audio.get('settings/home-recent.json');return {config:homeSchema.parse(legacy?await legacy.json():{mode:'auto',ids:[]}),revision:0};
}

export async function saveHome(db:D1Database,raw:unknown,revision:number,actor:string,request?:Request){
 const config=homeSchema.parse(raw);if(new Set(config.ids).size!==config.ids.length)throw new AuthError('Không được chọn trùng truyện.');
 const current=await db.prepare(`SELECT
  (SELECT value FROM site_settings WHERE key='home_recent' AND revision=?) AS previous,
  (SELECT COUNT(*) FROM novels WHERE id IN (SELECT value FROM json_each(?))) AS total`)
  .bind(revision,JSON.stringify(config.ids)).first<{previous:string|null;total:number}>();
 if(current?.total!==config.ids.length)throw new AuthError('Một truyện đã bị gỡ. Hãy tải lại danh sách.');
 const now=new Date().toISOString();
 const saved=await db.batch([
 db.prepare("INSERT INTO site_settings(key,value,revision,updated_at) SELECT 'home_recent',?,1,? WHERE (?=0 OR EXISTS (SELECT 1 FROM site_settings WHERE key='home_recent')) ON CONFLICT(key) DO UPDATE SET value=?,revision=site_settings.revision+1,updated_at=? WHERE site_settings.revision=?").bind(JSON.stringify(config),now,revision,JSON.stringify(config),now,revision),
 auditChange(db,actor,'home.save','home_recent',{before:current.previous?JSON.parse(current.previous):null,after:config},now,request)
 ]);
 if(!saved[0].meta.changes)throw new AuthError('Có người vừa thay đổi cấu hình. Hãy tải lại trước khi lưu.',409);
 return {config,revision:revision+1,message:'Đã cập nhật trang chủ.'};
}
