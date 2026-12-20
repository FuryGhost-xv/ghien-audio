import { z } from 'zod';
import { AuthError } from '../../accounts/server/auth-error';
import { requireUser } from '../../accounts/server/require-user';
import { memberBadge } from '../../accounts/domain/member-badges';
import { profileImageUrl } from '../../accounts/domain/profile-image';

const uuid = z.string().uuid();
const pageSize = 20;
function paging(url: URL) {
  const value = Number(url.searchParams.get('page') || 1);
  if (!Number.isSafeInteger(value) || value < 1 || value > 100000) throw new AuthError('Trang không hợp lệ.');
  return value;
}
async function visibleNovel(db: D1Database, novelId: string) {
  if (!await db.prepare("SELECT id FROM novels WHERE id=? AND status=1").bind(novelId).first()) throw new AuthError('Không tìm thấy truyện.', 404);
}
type CommentRow = { id:string; novel_id:string; user_id:string; parent_id:string|null; comment:string; deleted_at:string|null; created_at:string; updated_at:string; name:string; role:string; member_badge:string; avatar_key:string|null; reply_count?:number; novel_data?:string };
function toStoryComment(row: CommentRow) { return { id:row.id, novelId:row.novel_id, parentId:row.parent_id, comment:row.deleted_at?'Bình luận đã được gỡ.':row.comment, deleted:Boolean(row.deleted_at), replyCount:row.reply_count||0, createdAt:row.created_at, updatedAt:row.updated_at, author:{id:row.user_id,name:row.name,role:row.role==='ADMIN'?'ADMIN':'LISTENER',memberBadge:memberBadge(row.member_badge).id,avatarUrl:profileImageUrl(row.avatar_key)}, ...(row.novel_data ? {novel:JSON.parse(row.novel_data)} : {}) }; }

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
    const count = await db.prepare(`SELECT COUNT(*) AS total FROM comments c JOIN novels n ON n.id=c.novel_id WHERE ${filter} AND n.status=1`).bind(target).first<{total:number}>();
    const total = count?.total || 0, pages = Math.max(1,Math.ceil(total/pageSize)), page = Math.min(paging(url), pages);
    const order=parentId?'ASC':'DESC';
    const rows = await db.prepare(`SELECT c.*,u.name,u.role,u.member_badge,u.avatar_key,(SELECT COUNT(*) FROM comments r WHERE r.parent_id=c.id AND r.deleted_at IS NULL) AS reply_count${mine?',n.data AS novel_data':''} FROM comments c JOIN users u ON u.id=c.user_id JOIN novels n ON n.id=c.novel_id WHERE ${filter} AND n.status=1 ORDER BY c.created_at ${order},c.id ${order} LIMIT ? OFFSET ?`).bind(target,pageSize,(page-1)*pageSize).all<CommentRow>();
    const allCount=!mine&&!parentId?await db.prepare("SELECT COUNT(*) AS total FROM comments WHERE novel_id=? AND deleted_at IS NULL").bind(novelId).first<{total:number}>():null;
    return {items:rows.results.map(toStoryComment),total,commentTotal:allCount?.total??total,page,pages,pageSize};
  }
  if (request.method !== 'POST') throw new AuthError('Phương thức không được hỗ trợ.',405);
  const user = await requireUser(db,request);
  const commentText = z.string().trim().min(1,'Bình luận không được để trống.').max(2000,'Bình luận tối đa 2.000 ký tự.');
  const input = z.discriminatedUnion('action',[
    z.object({action:z.literal('create'),novelId:uuid,parentId:uuid.optional(),comment:commentText}).strict(),
    z.object({action:z.literal('edit'),id:uuid,comment:commentText,updatedAt:z.string()}).strict(),
    z.object({action:z.literal('remove'),id:uuid}).strict(),
    z.object({action:z.literal('restore'),id:uuid}).strict(),
  ]).parse(raw);
  const now = new Date().toISOString();
  if (input.action === 'create') {
    await visibleNovel(db,input.novelId);
    if(input.parentId&&!await db.prepare("SELECT id FROM comments WHERE id=? AND novel_id=? AND parent_id IS NULL AND deleted_at IS NULL").bind(input.parentId,input.novelId).first())throw new AuthError('Bình luận gốc không còn khả dụng để trả lời.',404);
    // One atomic conditional insert prevents parallel requests bypassing the posting limit.
    const result = await db.prepare("INSERT INTO comments(id,novel_id,user_id,parent_id,comment,created_at,updated_at) SELECT ?,?,?,?,?,?,? WHERE (? IS NULL OR EXISTS(SELECT 1 FROM comments WHERE id=? AND novel_id=? AND parent_id IS NULL AND deleted_at IS NULL)) AND NOT EXISTS(SELECT 1 FROM comments WHERE user_id=? AND created_at>?) AND (SELECT COUNT(*) FROM comments WHERE user_id=? AND created_at>?)<20").bind(crypto.randomUUID(),input.novelId,user.id,input.parentId||null,input.comment,now,now,input.parentId||null,input.parentId||null,input.novelId,user.id,new Date(Date.now()-30000).toISOString(),user.id,new Date(Date.now()-3600000).toISOString()).run();
    if (!result.meta.changes) throw new AuthError('Vui lòng chờ 30 giây trước khi bình luận tiếp. Mỗi giờ có thể gửi tối đa 20 bình luận.',429);
    return {message:'Đã gửi bình luận.'};
  }
  const row = await db.prepare("SELECT c.*,u.name,u.avatar_key FROM comments c JOIN users u ON u.id=c.user_id WHERE c.id=?").bind(input.id).first<CommentRow & {deleted_at:string|null}>();
  if (!row || (row.user_id !== user.id && !(user.role === 'ADMIN' && input.action === 'remove'))) throw new AuthError('Không tìm thấy bình luận hoặc bạn không có quyền thao tác.',404);
  await visibleNovel(db,row.novel_id);
  if (input.action === 'edit') {
    if (row.deleted_at) throw new AuthError('Bình luận đã được gỡ.',404);
    const result = await db.prepare("UPDATE comments SET comment=?,updated_at=? WHERE id=? AND user_id=? AND updated_at=? AND deleted_at IS NULL").bind(input.comment,now,input.id,user.id,input.updatedAt).run();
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

