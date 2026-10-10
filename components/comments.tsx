'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { MessageSquare, Pencil, Send, Trash2 } from 'lucide-react';
import { api, errorMessage, useResource, type Novel } from './api';
import { Loading, Notice, EmptyState } from './ui';

export type ProfileUser={id:string;name:string;email:string;role?:string;createdAt:string;bio?:string;avatarUrl?:string|null;bannerUrl?:string|null};
export type StoryComment={id:string;novelId:string;body:string;createdAt:string;updatedAt:string;author:{id:string;name:string;avatarUrl?:string|null};novel?:Novel};
type CommentsData={items:StoryComment[];total:number;page:number;pages:number;pageSize:number};
export function UserAvatar({user,className=''}:{user:{name:string;avatarUrl?:string|null};className?:string}) {
  const [failed,setFailed]=useState('');
  return <span className={`user-avatar ${className}`}>{user.avatarUrl&&failed!==user.avatarUrl?<img src={user.avatarUrl} alt={`Ảnh đại diện ${user.name}`} loading="lazy" onError={()=>setFailed(user.avatarUrl!)}/>:<span aria-hidden="true">{Array.from(user.name.trim())[0]?.toLocaleUpperCase('vi')||'G'}</span>}</span>;
}
function timestamp(value:string){return new Date(value).toLocaleString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});}
export function CommentsSection({novelId,mine=false,onChanged}:{novelId?:string;mine?:boolean;onChanged?:()=>void}) {
  const session=useResource<{user:ProfileUser|null}>('/api/auth/session');
  const [page,setPage]=useState(1);
  const resource=useResource<CommentsData>(`/api/comments?${mine?'mine=1':`novelId=${novelId}`}&page=${page}`);
  const [text,setText]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  const [editing,setEditing]=useState<StoryComment|null>(null),[editText,setEditText]=useState('');
  const [undo,setUndo]=useState<string|null>(null);
  const user=session.data?.user;
  async function action(input:unknown,success:string) {
    setBusy(true);setError('');setMessage('');
    try {const result=await api<{canUndo?:boolean}>('/api/comments',input);resource.reload();onChanged?.();setMessage(success);return result;}
    catch(cause){setError(errorMessage(cause));session.reload();return null;}
    finally{setBusy(false);}
  }
  async function submit(event:FormEvent) {
    event.preventDefault();if(!text.trim())return;
    if(await action({action:'create',novelId,body:text},'Đã gửi bình luận.')){setText('');setPage(1);}
  }
  if(mine&&session.loading)return <Loading/>;
  if(mine&&!user)return <div className="comment-login"><MessageSquare size={24}/><h2>Bình luận của bạn</h2><p>Đăng nhập để xem và quản lý những bình luận đã gửi.</p><Link href="/account" className="button button-primary">Đăng nhập</Link></div>;
  return <section className={`comments-section ${mine?'comments-personal':''}`} aria-label={mine?'Bình luận của bạn':'Bình luận truyện'}>
    <header className="comments-heading"><h2><MessageSquare size={21}/>{mine?'Bình luận của bạn':'Bình luận'}<span>{resource.data?.total||0}</span></h2>{!mine&&<p>Chia sẻ cảm nhận về câu chuyện.</p>}</header>
    {!mine&&(session.loading?<Loading label="Đang kiểm tra đăng nhập…"/>:user?<form className="comment-composer" onSubmit={event=>void submit(event)}>
      <UserAvatar user={user}/><div><label htmlFor="story-comment-input">Bình luận với tên <strong>{user.name}</strong></label><textarea id="story-comment-input" rows={3} placeholder="Bạn nghĩ gì về câu chuyện này?" value={text} maxLength={2000} disabled={busy} onChange={event=>setText(event.target.value)}/><div className="comment-composer-footer"><span>{text.length}/2.000</span><button className="button button-primary" disabled={busy||!text.trim()}><Send size={16}/>{busy?'Đang gửi…':'Gửi bình luận'}</button></div></div>
    </form>:<div className="comment-login-inline"><MessageSquare size={20}/><p>Bạn cần <Link href="/account">đăng nhập</Link> để bình luận.</p></div>)}
    {error&&<Notice>{error}</Notice>}
    {(message||undo)&&<div className="comment-feedback" role="status"><span>{message}</span>{undo&&<button className="text-link" disabled={busy} onClick={async()=>{if(await action({action:'restore',id:undo},'Đã khôi phục bình luận.'))setUndo(null);}}>Hoàn tác gỡ bình luận</button>}</div>}
    {resource.loading?<Loading label="Đang tải bình luận…"/>:resource.error?<Notice>{resource.error}<button className="text-link" onClick={resource.reload}>Thử lại</button></Notice>:resource.data?.items.length?<div className="comment-feed">{resource.data.items.map(item=><article className="comment-item" key={item.id}>
      <UserAvatar user={item.author}/><div className="comment-content"><div className="comment-byline"><strong>{item.author.name}</strong><time dateTime={item.createdAt}>{timestamp(item.createdAt)}</time>{item.updatedAt!==item.createdAt&&<span>Đã chỉnh sửa</span>}</div>
      {mine&&item.novel&&<Link className="comment-story-link" href={`/novels/${item.novelId}`}>{item.novel.title}</Link>}
      {editing?.id===item.id?<form onSubmit={async event=>{event.preventDefault();if(await action({action:'edit',id:item.id,body:editText,updatedAt:editing.updatedAt},'Đã cập nhật bình luận.'))setEditing(null);}} className="comment-edit"><textarea aria-label="Chỉnh sửa bình luận" rows={3} value={editText} maxLength={2000} disabled={busy} onChange={event=>setEditText(event.target.value)}/><div><button className="button button-secondary" type="button" disabled={busy} onClick={()=>setEditing(null)}>Hủy</button><button className="button button-primary" disabled={busy||!editText.trim()}>Lưu thay đổi</button></div></form>:<p className="comment-body">{item.body}</p>}
      {user&&(user.id===item.author.id||user.role==='ADMIN')&&<div className="comment-actions">{user.id===item.author.id&&<button disabled={busy} onClick={()=>{setEditing(item);setEditText(item.body);setError('');}}><Pencil size={14}/>Sửa</button>}<button disabled={busy} onClick={async()=>{const result=await action({action:'remove',id:item.id},'Đã gỡ bình luận.');if(result){setUndo(result.canUndo?item.id:null);setEditing(null);}}}><Trash2 size={14}/>Gỡ bình luận</button></div>}
      </div>
    </article>)}</div>:<EmptyState title={mine?'Bạn chưa có bình luận nào':'Chưa có bình luận'}>{mine?'Bình luận của bạn tại các trang truyện sẽ xuất hiện ở đây.':'Hãy là người đầu tiên chia sẻ cảm nhận.'}</EmptyState>}
    {resource.data&&resource.data.pages>1&&<nav className="comments-pagination" aria-label="Trang bình luận"><button className="button button-secondary" disabled={resource.loading||resource.data.page<=1} onClick={()=>setPage(resource.data!.page-1)}>Trước</button><span>{resource.data.page} / {resource.data.pages}</span><button className="button button-secondary" disabled={resource.loading||resource.data.page>=resource.data.pages} onClick={()=>setPage(resource.data!.page+1)}>Sau</button></nav>}
  </section>;
}
