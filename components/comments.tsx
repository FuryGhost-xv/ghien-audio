'use client';
import Link from 'next/link';
import { memberBadge } from '../lib/member-badges';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Ellipsis, MessageSquare, Pencil, Send, Trash2 } from 'lucide-react';
import { api, errorMessage, useResource, type Novel } from './api';
import { Loading, Notice, EmptyState } from './ui';

export type ProfileUser={id:string;name:string;email:string;role?:string;memberBadge?:string;createdAt:string;bio?:string;avatarUrl?:string|null;bannerUrl?:string|null};
export type StoryComment={id:string;novelId:string;parentId?:string|null;deleted?:boolean;replyCount?:number;body:string;createdAt:string;updatedAt:string;author:{id:string;name:string;role?:string;memberBadge?:string;avatarUrl?:string|null};novel?:Novel};
type CommentsData={items:StoryComment[];total:number;commentTotal?:number;page:number;pages:number;pageSize:number};
export function UserBadge({role,badge}:{role?:string;badge?:string}) {
  const item=memberBadge(badge);
  return <>{role==='ADMIN'&&<span className="user-badge user-badge-admin">Admin</span>}{item.id!=='none'&&<span className={`user-badge badge-tone-${item.tone}`}>{item.label}</span>}</>;
}
function ReplyThread({novelId,parentId,renderItem}:{novelId:string;parentId:string;renderItem:(item:StoryComment)=>ReactNode}) {
  const [page,setPage]=useState(1);
  const replies=useResource<CommentsData>(`/api/comments?novelId=${novelId}&parentId=${parentId}&page=${page}`);
  return <div className="comment-replies" aria-label="Phản hồi bình luận">{replies.loading?<Loading label="Đang tải phản hồi…"/>:replies.error?<Notice>{replies.error}<button className="text-link" onClick={replies.reload}>Thử lại</button></Notice>:<>{replies.data?.items.map(renderItem)}{replies.data&&replies.data.pages>1&&<nav className="comments-pagination" aria-label="Trang phản hồi"><button className="text-link" disabled={replies.data.page<=1} onClick={()=>setPage(replies.data!.page-1)}>Trước</button><span>{replies.data.page}/{replies.data.pages}</span><button className="text-link" disabled={replies.data.page>=replies.data.pages} onClick={()=>setPage(replies.data!.page+1)}>Sau</button></nav>}</>}</div>;
}
export function UserAvatar({user,className=''}:{user:{name:string;avatarUrl?:string|null};className?:string}) {
  const [failed,setFailed]=useState('');
  return <span className={`user-avatar ${className}`}>{user.avatarUrl&&failed!==user.avatarUrl?<img src={user.avatarUrl} alt={`Ảnh đại diện ${user.name}`} loading="lazy" onError={()=>setFailed(user.avatarUrl!)}/>:<span aria-hidden="true">{Array.from(user.name.trim())[0]?.toLocaleUpperCase('vi')||'G'}</span>}</span>;
}
function timestamp(value:string){return new Date(value).toLocaleString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});}
function CommentActions({canEdit,busy,onEdit,onRemove}:{canEdit:boolean;busy:boolean;onEdit:()=>void;onRemove:()=>void}) {
  const [open,setOpen]=useState(false);
  const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
  const menuId=useId();
  function close(){setOpen(false);trigger.current?.focus();}
  useEffect(()=>{
    if(!open)return;
    root.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    function outside(event:PointerEvent){if(!root.current?.contains(event.target as Node))setOpen(false);}
    function escape(event:KeyboardEvent){if(event.key==='Escape'){event.preventDefault();setOpen(false);trigger.current?.focus();}}
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
  },[open]);
  return <div className="comment-action-menu" ref={root} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node))setOpen(false);}}>
    <button ref={trigger} type="button" className="comment-menu-trigger" aria-label="Tùy chọn bình luận" aria-haspopup="menu" aria-expanded={open} aria-controls={open?menuId:undefined} disabled={busy} onClick={()=>setOpen(!open)} onKeyDown={event=>{if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();setOpen(true);}}}><Ellipsis size={20}/></button>
    {open&&<div id={menuId} className="comment-menu-dropdown" role="menu" aria-label="Tùy chọn bình luận" onKeyDown={event=>{
      const items=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
      const current=items.indexOf(document.activeElement as HTMLButtonElement);
      let next:number|undefined;
      if(event.key==='ArrowDown')next=(current+1)%items.length;
      if(event.key==='ArrowUp')next=(current-1+items.length)%items.length;
      if(event.key==='Home')next=0;if(event.key==='End')next=items.length-1;
      if(next!==undefined){event.preventDefault();items[next]?.focus();}
    }}>
      {canEdit&&<button type="button" role="menuitem" onClick={()=>{close();onEdit();}}><Pencil size={16}/>Chỉnh sửa</button>}
      <button type="button" role="menuitem" className="comment-menu-remove" onClick={()=>{close();onRemove();}}><Trash2 size={16}/>Gỡ bình luận</button>
    </div>}
  </div>;
}
export function CommentsSection({novelId,mine=false,onChanged}:{novelId?:string;mine?:boolean;onChanged?:()=>void}) {
  const session=useResource<{user:ProfileUser|null}>('/api/auth/session');
  const [page,setPage]=useState(1);
  const resource=useResource<CommentsData>(`/api/comments?${mine?'mine=1':`novelId=${novelId}`}&page=${page}`);
  const [text,setText]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  const [editing,setEditing]=useState<StoryComment|null>(null),[editText,setEditText]=useState('');
  const [undo,setUndo]=useState<string|null>(null);
  const [expanded,setExpanded]=useState<Record<string,boolean>>({}),[replying,setReplying]=useState<string|null>(null),[replyText,setReplyText]=useState('');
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
  function renderItem(item:StoryComment):ReactNode {
    return <article className={`comment-item ${item.parentId?'comment-reply-item':''}`} key={item.id}>
      <UserAvatar user={item.author}/><div className="comment-content"><div className="comment-topline"><div className="comment-byline"><strong>{item.author.name}</strong><UserBadge role={item.author.role} badge={item.author.memberBadge}/><time dateTime={item.createdAt}>{timestamp(item.createdAt)}</time>{!item.deleted&&item.updatedAt!==item.createdAt&&<span>Đã chỉnh sửa</span>}</div>
      {!item.deleted&&user&&(user.id===item.author.id||user.role==='ADMIN')&&<CommentActions canEdit={user.id===item.author.id} busy={busy} onEdit={()=>{setEditing(item);setEditText(item.body);setError('');}} onRemove={()=>{void (async()=>{const result=await action({action:'remove',id:item.id},'Đã gỡ bình luận.');if(result){setUndo(result.canUndo?item.id:null);setEditing(null);}})();}}/>}</div>
      {mine&&item.novel&&<Link className="comment-story-link" href={`/novels/${item.novelId}`}>{item.parentId?'Phản hồi tại · ':''}{item.novel.title}</Link>}
      {editing?.id===item.id?<form onSubmit={async event=>{event.preventDefault();if(await action({action:'edit',id:item.id,body:editText,updatedAt:editing.updatedAt},'Đã cập nhật bình luận.'))setEditing(null);}} className="comment-edit"><textarea autoFocus aria-label="Chỉnh sửa bình luận" rows={3} value={editText} maxLength={2000} disabled={busy} onChange={event=>setEditText(event.target.value)}/><div><button className="button button-secondary" type="button" disabled={busy} onClick={()=>setEditing(null)}>Hủy</button><button className="button button-primary" disabled={busy||!editText.trim()}>Lưu thay đổi</button></div></form>:<p className={`comment-body ${item.deleted?'comment-deleted':''}`}>{item.body}</p>}
      {!mine&&!item.parentId&&<><div className="comment-thread-actions">{!item.deleted&&(user?<button disabled={busy} onClick={()=>{setReplying(item.id);setReplyText('');setExpanded(previous=>({...previous,[item.id]:true}));}}>Trả lời</button>:<Link href="/account">Đăng nhập để trả lời</Link>)}{Boolean(item.replyCount)&&<button aria-expanded={Boolean(expanded[item.id])} onClick={()=>setExpanded(previous=>({...previous,[item.id]:!previous[item.id]}))}>{expanded[item.id]?'Ẩn phản hồi':`Xem ${item.replyCount} phản hồi`}</button>}</div>
      {expanded[item.id]&&Boolean(item.replyCount)&&<ReplyThread novelId={item.novelId} parentId={item.id} renderItem={renderItem}/>}
      {!item.deleted&&replying===item.id&&user&&<form className="comment-reply-composer" onSubmit={async event=>{event.preventDefault();if(!replyText.trim())return;if(await action({action:'create',novelId:item.novelId,parentId:item.id,body:replyText},'Đã gửi phản hồi.')){setReplyText('');setReplying(null);setExpanded(previous=>({...previous,[item.id]:true}));}}}><label htmlFor={`reply-${item.id}`}>Trả lời {item.author.name}</label><textarea autoFocus id={`reply-${item.id}`} rows={2} placeholder="Viết phản hồi của bạn…" maxLength={2000} disabled={busy} value={replyText} onChange={event=>setReplyText(event.target.value)}/><div><span>{replyText.length}/2.000</span><button type="button" className="button button-secondary" disabled={busy} onClick={()=>setReplying(null)}>Hủy</button><button className="button button-primary" disabled={busy||!replyText.trim()}><Send size={14}/>Gửi phản hồi</button></div></form>}</>}
      </div>
    </article>;
  }
  if(mine&&session.loading)return <Loading/>;
  if(mine&&!user)return <div className="comment-login"><MessageSquare size={24}/><h2>Bình luận của bạn</h2><p>Đăng nhập để xem và quản lý những bình luận đã gửi.</p><Link href="/account" className="button button-primary">Đăng nhập</Link></div>;
  return <section className={`comments-section ${mine?'comments-personal':''}`} aria-label={mine?'Bình luận của bạn':'Bình luận truyện'}>
    <header className="comments-heading"><h2><MessageSquare size={21}/>{mine?'Bình luận của bạn':'Bình luận'}<span>{resource.data?.commentTotal??resource.data?.total??0}</span></h2>{!mine&&<p>Chia sẻ cảm nhận về câu chuyện.</p>}</header>
    {!mine&&(session.loading?<Loading label="Đang kiểm tra đăng nhập…"/>:user?<form className="comment-composer" onSubmit={event=>void submit(event)}>
      <UserAvatar user={user}/><div><label htmlFor="story-comment-input">Bình luận với tên <strong>{user.name}</strong></label><textarea id="story-comment-input" rows={3} placeholder="Bạn nghĩ gì về câu chuyện này?" value={text} maxLength={2000} disabled={busy} onChange={event=>setText(event.target.value)}/><div className="comment-composer-footer"><span>{text.length}/2.000</span><button className="button button-primary" disabled={busy||!text.trim()}><Send size={16}/>{busy?'Đang gửi…':'Gửi bình luận'}</button></div></div>
    </form>:<div className="comment-login-inline"><MessageSquare size={20}/><p>Bạn cần <Link href="/account">đăng nhập</Link> để bình luận.</p></div>)}
    {error&&<Notice>{error}</Notice>}
    {(message||undo)&&<div className="comment-feedback" role="status"><span>{message}</span>{undo&&<button className="text-link" disabled={busy} onClick={async()=>{if(await action({action:'restore',id:undo},'Đã khôi phục bình luận.'))setUndo(null);}}>Hoàn tác gỡ bình luận</button>}</div>}
    {resource.loading?<Loading label="Đang tải bình luận…"/>:resource.error?<Notice>{resource.error}<button className="text-link" onClick={resource.reload}>Thử lại</button></Notice>:resource.data?.items.length?<div className="comment-feed">{resource.data.items.map(renderItem)}</div>:<EmptyState title={mine?'Bạn chưa có bình luận nào':'Chưa có bình luận'}>{mine?'Bình luận của bạn tại các trang truyện sẽ xuất hiện ở đây.':'Hãy là người đầu tiên chia sẻ cảm nhận.'}</EmptyState>}
    {resource.data&&resource.data.pages>1&&<nav className="comments-pagination" aria-label="Trang bình luận"><button className="button button-secondary" disabled={resource.loading||resource.data.page<=1} onClick={()=>setPage(resource.data!.page-1)}>Trước</button><span>{resource.data.page} / {resource.data.pages}</span><button className="button button-secondary" disabled={resource.loading||resource.data.page>=resource.data.pages} onClick={()=>setPage(resource.data!.page+1)}>Sau</button></nav>}
  </section>;
}
