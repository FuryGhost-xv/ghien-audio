import { cookies } from 'next/headers';
import { randomBytes, createHash } from 'node:crypto';
import { z } from 'zod';
import { normalizeDisplayName, displayNameError } from './display-name';
import { memberBadge } from './member-badges';

import {AuthError} from './auth-error';
import {hashPassword,verifyPassword} from './password-crypto';
import {after} from 'next/server';
import {mailConfiguration} from './catalog-store';
import {preparePasswordReset,deliverPasswordReset,resetPassword} from './password-reset';
export {AuthError} from './auth-error';
export {hashPassword,verifyPassword} from './password-crypto';
export type Account = {id:string;email:string;name:string;createdAt:string;role:'ADMIN'|'LISTENER';memberBadge?:string;avatarUrl?:string|null;bannerUrl?:string|null;bio?:string};
const email=z.string().trim().email('Email không hợp lệ.').max(254).transform(v=>v.toLowerCase());
const password=z.string().min(12,'Mật khẩu cần ít nhất 12 ký tự.').max(128,'Mật khẩu tối đa 128 ký tự.');
const loginSchema=z.object({email,password:z.string().min(1).max(128),remember:z.boolean().default(false),importGuest:z.boolean().default(false)});
const registerSchema=z.object({email,password,name:z.string().transform(normalizeDisplayName).superRefine((value,ctx)=>{const message=displayNameError(value);if(message)ctx.addIssue({code:z.ZodIssueCode.custom,message});}),remember:z.boolean().default(false),importGuest:z.boolean().default(true)});
const SESSION='ghien_session';
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
const token=()=>randomBytes(32).toString('hex');
export function requireSameOrigin(request:Request){
 const origin=request.headers.get('origin');
 if(!origin||origin!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')throw new AuthError('Yêu cầu không hợp lệ. Hãy tải lại trang.',403);
}
export async function currentAccount(db:D1Database):Promise<Account|null>{
 const value=(await cookies()).get(SESSION)?.value;
 if(!value||!/^[a-f0-9]{64}$/.test(value))return null;
 const row=await db.prepare('SELECT u.id,u.email,u.name,u.created_at,u.role,u.member_badge,u.avatar_key,u.banner_key,u.bio FROM user_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?').bind(digest(value),new Date().toISOString()).first<{id:string;email:string;name:string;created_at:string;role:'ADMIN'|'LISTENER';member_badge:string;avatar_key:string|null;banner_key:string|null;bio:string}>();
 return row?{id:row.id,email:row.email,name:row.name,createdAt:row.created_at,role:row.role,memberBadge:memberBadge(row.member_badge).id,avatarUrl:row.avatar_key?"/api/profile/media/"+row.avatar_key:null,bannerUrl:row.banner_key?"/api/profile/media/"+row.banner_key:null,bio:row.bio}:null;
}
export async function listenerIdentity(db:D1Database){
 const account=await currentAccount(db);if(account)return 'account:'+account.id;
 const jar=await cookies(),old=jar.get('ghien_listener')?.value;if(old&&/^[a-f0-9]{64}$/.test(old))return old;
 const value=token();jar.set('ghien_listener',value,{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/',maxAge:31536000});return value;
}
async function rateLimit(db:D1Database,request:Request,address:string,register:boolean){
 const now=Date.now(),window=Math.floor(now/900000),expires=new Date((window+1)*900000).toISOString();
 const ip=request.headers.get('cf-connecting-ip')||'unknown';
 const keys=[{key:digest(window+':ip:'+ip+':'+(register?'register':'login')),limit:register?10:50},{key:digest(window+':email:'+address),limit:10}];
 const results=await db.batch(keys.map(({key})=>db.prepare('INSERT INTO auth_attempts(key,count,expires_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count').bind(key,expires)));
 if(results.some((r,i)=>Number((r.results[0] as {count:number})?.count)>keys[i].limit))throw new AuthError('Bạn đã thử quá nhiều lần. Vui lòng thử lại sau 15 phút.',429);
 await db.prepare('DELETE FROM auth_attempts WHERE expires_at<?').bind(new Date(now).toISOString()).run();
}
async function mergeGuest(db:D1Database,userId:string){
 const jar=await cookies(),guest=jar.get('ghien_listener')?.value;if(!guest||!/^[a-f0-9]{64}$/.test(guest))return;
 const actor='account:'+userId;
 // Only import a browser's anonymous data, never another account's records.
 await db.batch([
  db.prepare('INSERT INTO progress(listener,chapter_id,position,updated_at) SELECT ?,chapter_id,position,updated_at FROM progress WHERE listener=? ON CONFLICT(listener,chapter_id) DO UPDATE SET position=excluded.position,updated_at=excluded.updated_at WHERE excluded.updated_at>progress.updated_at').bind(actor,guest),
  db.prepare('INSERT OR IGNORE INTO library(listener,novel_id,kind) SELECT ?,novel_id,kind FROM library WHERE listener=?').bind(actor,guest),
 ]);
 const lists=await db.prepare('SELECT id,name,name_key FROM collections WHERE listener=? ORDER BY created_at,id LIMIT 50').bind(guest).all<{id:string;name:string;name_key:string}>();
 for(const list of lists.results){
  const existing=await db.prepare('SELECT id FROM collections WHERE listener=? AND name_key=?').bind(actor,list.name_key).first<{id:string}>();
  if(existing){await db.prepare('INSERT OR IGNORE INTO collection_items(collection_id,novel_id) SELECT ?,novel_id FROM collection_items WHERE collection_id=? AND novel_id NOT IN (SELECT novel_id FROM collection_items WHERE collection_id=?) LIMIT max(0,200-(SELECT COUNT(*) FROM collection_items WHERE collection_id=?))').bind(existing.id,list.id,existing.id,existing.id).run();}
  else await db.prepare('INSERT OR IGNORE INTO collections(id,listener,name,name_key,created_at) SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM collections WHERE listener=?)<50').bind(crypto.randomUUID(),actor,list.name,list.name_key,new Date().toISOString(),actor).run();
  const target=await db.prepare('SELECT id FROM collections WHERE listener=? AND name_key=?').bind(actor,list.name_key).first<{id:string}>();
  if(target&&!existing)await db.prepare('INSERT OR IGNORE INTO collection_items(collection_id,novel_id) SELECT ?,novel_id FROM collection_items WHERE collection_id=? LIMIT 200').bind(target.id,list.id).run();
 }
 jar.set('ghien_listener',token(),{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/',maxAge:31536000});
}
export async function authAction(db:D1Database,request:Request,path:string,raw?:unknown){
 if(path==='auth/session'){if(request.method!=='GET')throw new AuthError('Phương thức không được hỗ trợ.',405);return {user:await currentAccount(db)};}
 if(request.method!=='POST')throw new AuthError('Phương thức không được hỗ trợ.',405);
 requireSameOrigin(request);
 if(path==='auth/forgot-password'){
  const config=mailConfiguration();
  const address=await preparePasswordReset(db,request,raw,config);
  // Both existing and unknown emails get the same response before delivery work.
  after(async()=>{try{await deliverPasswordReset(db,address,config!);}catch{console.error('auth.password_reset_delivery_failed');}});
  return {message:'Nếu email này đã đăng ký, bạn sẽ nhận được link đặt lại mật khẩu. Hãy kiểm tra cả thư mục spam.'};
 }
 if(path==='auth/reset-password'){
  await resetPassword(db,request,raw);
  (await cookies()).set(SESSION,'',{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/',maxAge:0});
  return {message:'Đã đổi mật khẩu. Hãy đăng nhập lại bằng mật khẩu mới.'};
 }
 const jar=await cookies();
 if(path==='auth/logout'){
  const value=jar.get(SESSION)?.value;if(value)await db.prepare('DELETE FROM user_sessions WHERE token_hash=?').bind(digest(value)).run();
  jar.set(SESSION,'',{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/',maxAge:0});
  jar.set('ghien_listener',token(),{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/',maxAge:31536000});return {user:null};
 }
 if(path!=='auth/register'&&path!=='auth/login')throw new AuthError('Không tìm thấy chức năng tài khoản.',404);
 const parsed=(path==='auth/register'?registerSchema:loginSchema).safeParse(raw);
 if(!parsed.success)throw new AuthError(parsed.error.issues[0]?.message||'Thông tin không hợp lệ.');
 const input=parsed.data;await rateLimit(db,request,input.email,path==='auth/register');
 let user:Account;
 if(path==='auth/register'){
  const encoded=await hashPassword(input.password),userId=crypto.randomUUID(),createdAt=new Date().toISOString();
  const result=await db.prepare('INSERT OR IGNORE INTO users(id,email,name,password_hash,created_at) VALUES(?,?,?,?,?)').bind(userId,input.email,'name' in input&&typeof input.name==='string'?input.name:'Người nghe',encoded,createdAt).run();
  if(!result.meta.changes)throw new AuthError('Không thể tạo tài khoản với email này. Nếu đã đăng ký, hãy đăng nhập.',409);
  user={id:userId,email:input.email,name:'name' in input&&typeof input.name==='string'?input.name:'Người nghe',createdAt,role:'LISTENER'};
 }else{
  const row=await db.prepare('SELECT id,email,name,password_hash,created_at,role FROM users WHERE email=?').bind(input.email).first<{id:string;email:string;name:string;password_hash:string;created_at:string;role:'ADMIN'|'LISTENER';avatar_key:string|null;banner_key:string|null;bio:string}>();
  // Equal KDF cost even for unknown emails avoids an account-existence timing shortcut.
  const dummy='scrypt$16384$8$5$00000000000000000000000000000000$'+ '00'.repeat(32);
  const valid=await verifyPassword(input.password,row?.password_hash||dummy);
  if(!row||!valid)throw new AuthError('Email hoặc mật khẩu không đúng.',401);
  user={id:row.id,email:row.email,name:row.name,createdAt:row.created_at,role:row.role};
 }
 if(input.importGuest)await mergeGuest(db,user.id);
 const value=token(),maxAge=(input.remember?30:7)*86400;
 const previous=jar.get(SESSION)?.value;
 await db.batch([
  db.prepare('DELETE FROM user_sessions WHERE expires_at<?').bind(new Date().toISOString()),
  ...(previous?[db.prepare('DELETE FROM user_sessions WHERE token_hash=?').bind(digest(previous))]:[]),
  db.prepare('INSERT INTO user_sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').bind(digest(value),user.id,new Date(Date.now()+maxAge*1000).toISOString()),
 ]);
 jar.set(SESSION,value,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge});
 return {user};
}
