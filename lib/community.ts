import { z } from 'zod';
import { currentAccount, requireSameOrigin, AuthError } from './auth';
import { displayNameError, normalizeDisplayName } from './display-name';
import { MEMBER_BADGES, memberBadge, type MemberBadgeId } from './member-badges';

const uuid = z.string().uuid();
const pageSize = 20;
const profileKey = /^profiles\/([a-f0-9-]{36})\/(avatar|banner)\/[a-f0-9]{64}\.webp$/;
export function profileImageUrl(key: string | null | undefined) { return key && profileKey.test(key) ? '/api/profile/media/' + key : null; }
async function requireUser(db: D1Database, request: Request) {
  const user = await currentAccount(db);
  if (!user) throw new AuthError('Hãy đăng nhập để tiếp tục.', 401);
  if (request.method !== 'GET') requireSameOrigin(request);
  return user;
}
function paging(url: URL) {
  const value = Number(url.searchParams.get('page') || 1);
  if (!Number.isSafeInteger(value) || value < 1 || value > 100000) throw new AuthError('Trang không hợp lệ.');
  return value;
}
async function visibleNovel(db: D1Database, novelId: string) {
  if (!await db.prepare("SELECT id FROM novels WHERE id=? AND visible=1").bind(novelId).first()) throw new AuthError('Không tìm thấy truyện.', 404);
}
type CommentRow = { id:string; novel_id:string; user_id:string; parent_id:string|null; body:string; deleted_at:string|null; created_at:string; updated_at:string; name:string; role:string; member_badge:string; avatar_key:string|null; reply_count?:number; novel_data?:string };
function comment(row: CommentRow) { return { id:row.id, novelId:row.novel_id, parentId:row.parent_id, body:row.deleted_at?'Bình luận đã được gỡ.':row.body, deleted:Boolean(row.deleted_at), replyCount:row.reply_count||0, createdAt:row.created_at, updatedAt:row.updated_at, author:{id:row.user_id,name:row.name,role:row.role==='ADMIN'?'ADMIN':'LISTENER',memberBadge:memberBadge(row.member_badge).id,avatarUrl:profileImageUrl(row.avatar_key)}, ...(row.novel_data ? {novel:JSON.parse(row.novel_data)} : {}) }; }

export async function commentsAction(db: D1Database, request: Request, raw?:unknown) {
  const url = new URL(request.url);
  if (request.method === 'GET') {
    const mine = url.searchParams.get('mine') === '1';
    const user = mine ? await requireUser(db, request) : null;
    const novelId = mine ? null : uuid.parse(url.searchParams.get('novelId'));
    if (novelId) await visibleNovel(db, novelId);
    const parentId = !mine&&url.searchParams.has('parentId') ? uuid.parse(url.searchParams.get('parentId')) : null;
    if(parentId&&!await db.prepare("SELECT id FROM comments WHERE id=? AND novel_id=? AND parent_id IS NULL").bind(parentId,novelId).first())throw new AuthError('Không tìm thấy bình luận gốc.',404);
    const liveThread = '(c.deleted_at IS NULL OR EXISTS(SELECT 1 FROM comments r WHERE r.parent_id=c.id AND r.deleted_at IS NULL))';
    const filter = mine ? 'c.user_id=? AND c.deleted_at IS NULL' : parentId ? 'c.parent_id=? AND c.deleted_at IS NULL' : 'c.novel_id=? AND c.parent_id IS NULL AND '+liveThread;
    const target = mine ? user!.id : parentId||novelId!;
    const count = await db.prepare(`SELECT COUNT(*) AS total FROM comments c JOIN novels n ON n.id=c.novel_id WHERE ${filter} AND n.visible=1`).bind(target).first<{total:number}>();
    const total = count?.total || 0, pages = Math.max(1,Math.ceil(total/pageSize)), page = Math.min(paging(url), pages);
    const order=parentId?'ASC':'DESC';
    const rows = await db.prepare(`SELECT c.*,u.name,u.role,u.member_badge,u.avatar_key,(SELECT COUNT(*) FROM comments r WHERE r.parent_id=c.id AND r.deleted_at IS NULL) AS reply_count${mine?',n.data AS novel_data':''} FROM comments c JOIN users u ON u.id=c.user_id JOIN novels n ON n.id=c.novel_id WHERE ${filter} AND n.visible=1 ORDER BY c.created_at ${order},c.id ${order} LIMIT ? OFFSET ?`).bind(target,pageSize,(page-1)*pageSize).all<CommentRow>();
    const allCount=!mine&&!parentId?await db.prepare("SELECT COUNT(*) AS total FROM comments WHERE novel_id=? AND deleted_at IS NULL").bind(novelId).first<{total:number}>():null;
    return {items:rows.results.map(comment),total,commentTotal:allCount?.total??total,page,pages,pageSize};
  }
  if (request.method !== 'POST') throw new AuthError('Phương thức không được hỗ trợ.',405);
  const user = await requireUser(db,request);
  const content = z.string().trim().min(1,'Bình luận không được để trống.').max(2000,'Bình luận tối đa 2.000 ký tự.');
  const input = z.discriminatedUnion('action',[
    z.object({action:z.literal('create'),novelId:uuid,parentId:uuid.optional(),body:content}).strict(),
    z.object({action:z.literal('edit'),id:uuid,body:content,updatedAt:z.string()}).strict(),
    z.object({action:z.literal('remove'),id:uuid}).strict(),
    z.object({action:z.literal('restore'),id:uuid}).strict(),
  ]).parse(raw);
  const now = new Date().toISOString();
  if (input.action === 'create') {
    await visibleNovel(db,input.novelId);
    if(input.parentId&&!await db.prepare("SELECT id FROM comments WHERE id=? AND novel_id=? AND parent_id IS NULL AND deleted_at IS NULL").bind(input.parentId,input.novelId).first())throw new AuthError('Bình luận gốc không còn khả dụng để trả lời.',404);
    // One atomic conditional insert prevents parallel requests bypassing the posting limit.
    const result = await db.prepare("INSERT INTO comments(id,novel_id,user_id,parent_id,body,created_at,updated_at) SELECT ?,?,?,?,?,?,? WHERE (? IS NULL OR EXISTS(SELECT 1 FROM comments WHERE id=? AND novel_id=? AND parent_id IS NULL AND deleted_at IS NULL)) AND NOT EXISTS(SELECT 1 FROM comments WHERE user_id=? AND created_at>?) AND (SELECT COUNT(*) FROM comments WHERE user_id=? AND created_at>?)<20").bind(crypto.randomUUID(),input.novelId,user.id,input.parentId||null,input.body,now,now,input.parentId||null,input.parentId||null,input.novelId,user.id,new Date(Date.now()-30000).toISOString(),user.id,new Date(Date.now()-3600000).toISOString()).run();
    if (!result.meta.changes) throw new AuthError('Vui lòng chờ 30 giây trước khi bình luận tiếp. Mỗi giờ có thể gửi tối đa 20 bình luận.',429);
    return {message:'Đã gửi bình luận.'};
  }
  const row = await db.prepare("SELECT c.*,u.name,u.avatar_key FROM comments c JOIN users u ON u.id=c.user_id WHERE c.id=?").bind(input.id).first<CommentRow & {deleted_at:string|null}>();
  if (!row || (row.user_id !== user.id && !(user.role === 'ADMIN' && input.action === 'remove'))) throw new AuthError('Không tìm thấy bình luận hoặc bạn không có quyền thao tác.',404);
  await visibleNovel(db,row.novel_id);
  if (input.action === 'edit') {
    if (row.deleted_at) throw new AuthError('Bình luận đã được gỡ.',404);
    const result = await db.prepare("UPDATE comments SET body=?,updated_at=? WHERE id=? AND user_id=? AND updated_at=? AND deleted_at IS NULL").bind(input.body,now,input.id,user.id,input.updatedAt).run();
    if (!result.meta.changes) throw new AuthError('Bình luận đã thay đổi. Hãy tải lại trước khi sửa.',409);
    return {message:'Đã cập nhật bình luận.'};
  }
  if (input.action === 'restore') {
    if (!row.deleted_at || Date.now()-Date.parse(row.deleted_at)>300000) throw new AuthError('Thời gian hoàn tác đã hết.',409);
    // Only an author's own removal may be restored, not a moderator's removal.
    const result = await db.prepare("UPDATE comments SET deleted_at=NULL,deleted_by=NULL WHERE id=? AND user_id=? AND deleted_by=? AND deleted_at>?").bind(input.id,user.id,user.id,new Date(Date.now()-300000).toISOString()).run();
    if (!result.meta.changes) throw new AuthError('Không thể khôi phục bình luận này.',403);
    return {message:'Đã khôi phục bình luận.'};
  }
  if (row.deleted_at) throw new AuthError('Bình luận đã được gỡ.',404);
  await db.prepare("UPDATE comments SET deleted_at=?,deleted_by=? WHERE id=? AND deleted_at IS NULL").bind(now,user.id,input.id).run();
  return {message:'Đã gỡ bình luận.',canUndo:row.user_id===user.id};
}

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
    const library = await db.prepare("SELECT SUM(CASE WHEN l.kind='follow' THEN 1 ELSE 0 END) AS following,SUM(CASE WHEN l.kind='favorite' THEN 1 ELSE 0 END) AS saved FROM reader_items l JOIN novels n ON n.id=l.novel_id WHERE l.listener=? AND l.collection_id IS NULL AND n.visible=1").bind(actor).first<{following:number;saved:number}>();
    const comments = await db.prepare("SELECT COUNT(*) AS total FROM comments c JOIN novels n ON n.id=c.novel_id WHERE c.user_id=? AND c.deleted_at IS NULL AND n.visible=1").bind(user.id).first<{total:number}>();
    const history = await db.prepare("SELECT COUNT(DISTINCT c.novel_id) AS total FROM listening_completions p JOIN chapters c ON c.id=p.chapter_id JOIN novels n ON n.id=c.novel_id WHERE p.listener=? AND n.visible=1").bind(actor).first<{total:number}>();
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
