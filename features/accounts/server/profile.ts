import { z } from 'zod';
import { currentAccount, AuthError } from './auth';
import { requireUser } from './require-user';
import { displayNameError, normalizeDisplayName } from '../domain/display-name';
import { MEMBER_BADGES, type MemberBadgeId } from '../domain/member-badges';
import { profileKey } from '../domain/profile-image';

export async function memberBadgeAction(db:D1Database,request:Request,raw:unknown) {
  const user=await requireUser(db,request);
  if(request.method!=='POST')throw new AuthError('Phương thức không được hỗ trợ.',405);
  const input=z.object({badge:z.enum(MEMBER_BADGES.map(item=>item.id) as [MemberBadgeId,...MemberBadgeId[]])}).strict().parse(raw);
  await db.prepare("UPDATE users SET member_badge=? WHERE id=?").bind(input.badge,user.id).run();
  return {user:await currentAccount(db),message:'Đã cập nhật nhãn cá nhân.'};
}

export async function profileAction(db:D1Database,request:Request,raw?:unknown) {
  const user = await requireUser(db,request);
  if (request.method === 'GET') {
    const actor = 'account:'+user.id;
    const library = await db.prepare("SELECT SUM(CASE WHEN l.kind='follow' THEN 1 ELSE 0 END) AS following,SUM(CASE WHEN l.kind='favorite' THEN 1 ELSE 0 END) AS saved FROM collection_items l JOIN novels n ON n.id=l.novel_id WHERE l.listener=? AND l.collection_id IS NULL AND n.status=1").bind(actor).first<{following:number;saved:number}>();
    const comments = await db.prepare("SELECT COUNT(*) AS total FROM comments c JOIN novels n ON n.id=c.novel_id WHERE c.user_id=? AND c.deleted_at IS NULL AND n.status=1").bind(user.id).first<{total:number}>();
    const history = await db.prepare("SELECT COUNT(DISTINCT c.novel_id) AS total FROM listening_completions p JOIN chapters c ON c.id=p.chapter_id JOIN novels n ON n.id=c.novel_id WHERE p.listener=? AND n.status=1").bind(actor).first<{total:number}>();
    return {user,stats:{following:library?.following||0,saved:library?.saved||0,comments:comments?.total||0,listened:history?.total||0}};
  }
  if (request.method !== 'POST') throw new AuthError('Phương thức không được hỗ trợ.',405);
  const input = z.object({name:z.string().transform(normalizeDisplayName).superRefine((name,ctx)=>{const message=displayNameError(name);if(message)ctx.addIssue({code:z.ZodIssueCode.custom,message});}),bio:z.string().trim().max(300,'Giới thiệu tối đa 300 ký tự.'),removeAvatar:z.boolean().default(false),removeBanner:z.boolean().default(false)}).strict().parse(raw);
  await db.prepare("UPDATE users SET name=?,bio=?,avatar_key=CASE WHEN ? THEN NULL ELSE avatar_key END,banner_key=CASE WHEN ? THEN NULL ELSE banner_key END WHERE id=?").bind(input.name,input.bio,input.removeAvatar?1:0,input.removeBanner?1:0,user.id).run();
  return {user:await currentAccount(db),message:'Đã cập nhật hồ sơ.'};
}

function webpSize(bytes:Uint8Array) {
  const text=(start:number,end:number)=>String.fromCharCode(...bytes.slice(start,end));
  if(bytes.length<30||text(0,4)!=='RIFF'||text(8,12)!=='WEBP')return null;
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(view.getUint32(4,true)+8!==bytes.length)return null;
  if(text(12,16)==='VP8X')return {width:1+bytes[24]+(bytes[25]<<8)+(bytes[26]<<16),height:1+bytes[27]+(bytes[28]<<8)+(bytes[29]<<16),animated:Boolean(bytes[20]&2)};
  if(text(12,16)==='VP8 '&&bytes[23]===0x9d&&bytes[24]===1&&bytes[25]===0x2a)return {width:view.getUint16(26,true)&0x3fff,height:view.getUint16(28,true)&0x3fff,animated:false};
  if(text(12,16)==='VP8L'&&bytes[20]===0x2f){const packed=view.getUint32(21,true);return {width:(packed&0x3fff)+1,height:((packed>>>14)&0x3fff)+1,animated:false};}
  return null;
}
export async function uploadProfileImage(db:D1Database,bucket:R2Bucket,request:Request,kind:'avatar'|'banner') {
  const user=await requireUser(db,request);
  if(request.method!=='POST')throw new AuthError('Phương thức không được hỗ trợ.',405);
  if(request.headers.get('content-type')?.split(';')[0]!=='image/webp')throw new AuthError('Ảnh cần được chuyển sang WebP trước khi tải lên.');
  const limit=kind==='avatar'?1024*1024:2*1024*1024;
  const reader=request.body?.getReader();if(!reader)throw new AuthError('Chưa có ảnh.');
  let length=0;const chunks:Uint8Array[]=[];
  try{while(true){const part=await reader.read();if(part.done)break;length+=part.value.byteLength;if(length>limit){await reader.cancel();throw new AuthError('Ảnh vượt quá dung lượng cho phép.',413);}chunks.push(part.value);}}finally{reader.releaseLock();}
  const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  const size=webpSize(bytes),max=kind==='avatar'?512:1600;
  if(!size||size.animated||size.width<1||size.height<1||size.width>max||size.height>max)throw new AuthError('Ảnh không hợp lệ hoặc có kích thước quá lớn.');
  const window=Math.floor(Date.now()/3600000),key='profile-upload:'+user.id+':'+window;
  const rate=await db.prepare("INSERT INTO auth_state(kind,key,count,expires_at) VALUES('LIMIT',?,1,?) ON CONFLICT(kind,key) DO UPDATE SET count=count+1 RETURNING count").bind(key,new Date((window+1)*3600000).toISOString()).first<{count:number}>();
  if((rate?.count||0)>20)throw new AuthError('Bạn đã đổi ảnh nhiều lần. Hãy thử lại sau một giờ.',429);
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(v=>v.toString(16).padStart(2,'0')).join('');
  const objectKey=`profiles/${user.id}/${kind}/${hash}.webp`;
  await bucket.put(objectKey,bytes,{httpMetadata:{contentType:'image/webp'}});
  await db.prepare(kind==='avatar'?'UPDATE users SET avatar_key=? WHERE id=?':'UPDATE users SET banner_key=? WHERE id=?').bind(objectKey,user.id).run();
  return {user:await currentAccount(db),message:'Đã cập nhật ảnh.'};
}
export async function readProfileImage(db:D1Database,bucket:R2Bucket,request:Request,key:string) {
  const match=key.match(profileKey);if(!match)throw new AuthError('Không tìm thấy ảnh.',404);
  const row=await db.prepare(match[2]==='avatar'?'SELECT id FROM users WHERE id=? AND avatar_key=?':'SELECT id FROM users WHERE id=? AND banner_key=?').bind(match[1],key).first();
  if(!row)throw new AuthError('Không tìm thấy ảnh.',404);
  const object=request.method==='HEAD'?await bucket.head(key):await bucket.get(key);if(!object)throw new AuthError('Không tìm thấy ảnh.',404);
  return new Response('body' in object?(object as R2ObjectBody).body:null,{headers:{'Content-Type':'image/webp','Content-Length':String(object.size),'Cache-Control':'public,max-age=86400','X-Content-Type-Options':'nosniff'}});
}
