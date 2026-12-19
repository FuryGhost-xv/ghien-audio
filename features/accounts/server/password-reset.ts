import {createHash,randomBytes} from 'node:crypto';
import {z} from 'zod';
import { AuthError } from './auth-error';
import { hashPassword } from './password-crypto';
import { sendPasswordResetEmail, type MailConfiguration } from './reset-mail';
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
const addressSchema=z.object({email:z.string().trim().email('Email không hợp lệ.').max(254).transform(v=>v.toLowerCase())}).strict();
const resetSchema=z.object({token:z.string().regex(/^[a-f0-9]{64}$/,'Link đặt lại mật khẩu không hợp lệ.'),password:z.string().min(12,'Mật khẩu cần ít nhất 12 ký tự.').max(128,'Mật khẩu tối đa 128 ký tự.')}).strict();
const invalidLink=()=>new AuthError('Link đã hết hạn hoặc đã được sử dụng. Hãy yêu cầu một link mới.');
type Limit={key:string;limit:number;expires:string};
function bucket(scope:string,identity:string,duration:number,limit:number):Limit{
 const window=Math.floor(Date.now()/duration);return {key:hash('password-reset:'+scope+':'+identity+':'+window),limit,expires:new Date((window+1)*duration).toISOString()};
}
async function enforceLimits(db:D1Database,limits:Limit[]){
 const results=await db.batch(limits.map(v=>db.prepare("INSERT INTO auth_state(kind,key,count,expires_at) VALUES('LIMIT',?,1,?) ON CONFLICT(kind,key) DO UPDATE SET count=count+1 RETURNING count").bind(v.key,v.expires)));
 await db.prepare("DELETE FROM auth_state WHERE kind='LIMIT' AND expires_at<?").bind(new Date().toISOString()).run();
 if(results.some((r,i)=>Number((r.results[0] as {count:number})?.count)>limits[i].limit))throw new AuthError('Bạn đã yêu cầu quá nhiều lần. Vui lòng thử lại sau.',429);
}
export async function preparePasswordReset(db:D1Database,request:Request,raw:unknown,config:MailConfiguration|null){
 const parsed=addressSchema.safeParse(raw);if(!parsed.success)throw new AuthError(parsed.error.issues[0]?.message||'Email không hợp lệ.');
 if(!config)throw new AuthError('Chức năng gửi email khôi phục đang được thiết lập. Vui lòng thử lại sau.',503);
 await enforceLimits(db,[bucket('request-ip',request.headers.get('cf-connecting-ip')||'unknown',900000,10),bucket('request-email',parsed.data.email,3600000,3),bucket('request-email-minute',parsed.data.email,60000,1)]);
 return parsed.data.email;
}
export async function deliverPasswordReset(db:D1Database,address:string,config:MailConfiguration,send=sendPasswordResetEmail){
 const user=await db.prepare("SELECT id FROM users WHERE email=?").bind(address).first<{id:string}>();
 if(!user)return;
 // Keep below the selected mail provider's quotas; the gateway also enforces rolling limits.
 const now=new Date(),month=now.toISOString().slice(0,7),nextMonth=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1)).toISOString();
 await enforceLimits(db,[bucket('delivery-hour','all',3600000,20),bucket('delivery-day','all',86400000,config.provider==='apps-script'?80:180),...(config.provider==='apps-script'?[]:[{key:hash('password-reset:delivery-month:'+month),limit:950,expires:nextMonth}])]);
 const value=randomBytes(32).toString('hex'),tokenHash=hash(value),created=now.toISOString();
 await db.batch([
  db.prepare("DELETE FROM auth_state WHERE kind='RESET' AND expires_at<=?").bind(created),
  db.prepare("INSERT INTO auth_state(kind,key,user_id,created_at,expires_at) VALUES('RESET',?,?,?,?)").bind(tokenHash,user.id,created,new Date(now.getTime()+1800000).toISOString()),
 ]);
 const link=new URL('/reset-password',config.siteOrigin);link.hash='token='+value;
 try{await send(config,address,link.toString());}catch{
  await db.prepare("DELETE FROM auth_state WHERE kind='RESET' AND key=?").bind(tokenHash).run();
  throw new Error('Password reset email delivery failed');
 }
}
export async function resetPassword(db:D1Database,request:Request,raw:unknown){
 const parsed=resetSchema.safeParse(raw);if(!parsed.success)throw new AuthError(parsed.error.issues[0]?.message||'Thông tin không hợp lệ.');
 await enforceLimits(db,[bucket('redeem-ip',request.headers.get('cf-connecting-ip')||'unknown',900000,20)]);
 const tokenHash=hash(parsed.data.token);
 const exists=await db.prepare("SELECT user_id FROM auth_state WHERE kind='RESET' AND key=? AND expires_at>?").bind(tokenHash,new Date().toISOString()).first();
 if(!exists)throw invalidLink();
 const encoded=await hashPassword(parsed.data.password),now=new Date().toISOString();
 // D1 batch is transactional. Every statement checks the same still-valid token;
 // deletion consumes it and revokes other reset links in the same transaction.
 const results=await db.batch([
  db.prepare("UPDATE users SET password_hash=? WHERE id=(SELECT user_id FROM auth_state WHERE kind='RESET' AND key=? AND expires_at>?)").bind(encoded,tokenHash,now),
  db.prepare("DELETE FROM auth_state WHERE kind='SESSION' AND user_id=(SELECT user_id FROM auth_state WHERE kind='RESET' AND key=? AND expires_at>?)").bind(tokenHash,now),
  db.prepare("DELETE FROM auth_state WHERE kind='RESET' AND user_id=(SELECT user_id FROM auth_state WHERE kind='RESET' AND key=? AND expires_at>?)").bind(tokenHash,now),
 ]);
 if(!results[0].meta.changes)throw invalidLink();
}
