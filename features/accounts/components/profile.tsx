'use client';
import Link from 'next/link';
import { MemberBadgePicker } from './member-badge-picker';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, CalendarDays, Mail, Pencil, LogOut, MessageSquare, BookOpen, Heart, Library, X } from 'lucide-react';
import { api, errorMessage } from '../../../shared/api/client';
import { dateLabel } from '../../../shared/format';
import { useResource } from '../../../shared/hooks/use-resource';
import { Notice } from '../../../components/feedback';
import { CommentsSection } from '../../comments/components/comments';
import { UserAvatar, UserBadge } from './user-identity';
import { type ProfileUser } from '../types';
import { normalizeDisplayName, displayNameError, displayNameLength } from '../domain/display-name';

type ProfileData={user:ProfileUser;stats:{following:number;saved:number;comments:number;listened:number}};
async function prepareImage(file:File,kind:'avatar'|'banner') {
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024)throw new Error('Chọn ảnh JPG, PNG hoặc WebP nhỏ hơn 10 MB.');
  const image=await createImageBitmap(file);
  try {
    const width=kind==='avatar'?512:1600,height=kind==='avatar'?512:560;
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const context=canvas.getContext('2d');if(!context)throw new Error('Trình duyệt chưa hỗ trợ xử lý ảnh.');
    const scale=Math.max(width/image.width,height/image.height),sourceWidth=width/scale,sourceHeight=height/scale;
    context.drawImage(image,(image.width-sourceWidth)/2,(image.height-sourceHeight)/2,sourceWidth,sourceHeight,0,0,width,height);
    const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('Không thể xử lý ảnh.')),'image/webp',.86));
    if(blob.type!=='image/webp')throw new Error('Trình duyệt chưa hỗ trợ chuyển ảnh WebP. Hãy dùng trình duyệt mới hơn.');
    return blob;
  } finally {image.close();}
}
export function ProfileView({initialUser,onLogout,busy:logoutBusy}:{initialUser:ProfileUser;onLogout:()=>void;busy:boolean}) {
  const profile=useResource<ProfileData>('/api/profile');
  const [editing,setEditing]=useState(false),[name,setName]=useState(initialUser.name),[bio,setBio]=useState(initialUser.bio||'');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  const [preview,setPreview]=useState<{kind:'avatar'|'banner';blob:Blob;url:string}|null>(null);
  const [tab,setTab]=useState<'overview'|'comments'>('overview');
  const avatarInput=useRef<HTMLInputElement>(null),bannerInput=useRef<HTMLInputElement>(null);
  const user=profile.data?.user||initialUser;
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview.url);},[preview]);
  function refresh(){profile.reload();window.dispatchEvent(new Event('ghien-profile-updated'));}
  async function selectImage(file:File|undefined,kind:'avatar'|'banner') {
    if(!file)return;setError('');setBusy(true);
    try{const blob=await prepareImage(file,kind);setPreview({kind,blob,url:URL.createObjectURL(blob)});}catch(cause){setError(errorMessage(cause));}finally{setBusy(false);}
  }
  async function upload() {
    if(!preview)return;setBusy(true);setError('');
    try{const response=await fetch('/api/profile/'+preview.kind,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'image/webp'},body:preview.blob});const result=await response.json() as {error?:{message?:string}};if(!response.ok)throw new Error(result.error?.message||'Không thể tải ảnh lên.');setPreview(null);setMessage('Đã cập nhật ảnh hồ sơ.');refresh();}catch(cause){setError(errorMessage(cause));}finally{setBusy(false);}
  }
  async function save(event:FormEvent) {
    event.preventDefault();setError('');setBusy(true);
    try{await api('/api/profile',{name:normalizeDisplayName(name),bio});setEditing(false);setMessage('Đã cập nhật hồ sơ.');refresh();}catch(cause){setError(errorMessage(cause));}finally{setBusy(false);}
  }
  async function removeImage(kind:'avatar'|'banner') {
    setBusy(true);setError('');try{await api('/api/profile',{name:user.name,bio:user.bio||'',removeAvatar:kind==='avatar',removeBanner:kind==='banner'});setMessage('Đã gỡ ảnh hồ sơ.');refresh();}catch(cause){setError(errorMessage(cause));}finally{setBusy(false);}
  }
  return <div className="profile-page">
    <section className="profile-hero" aria-label="Hồ sơ cá nhân">
      <div className="profile-banner">{user.bannerUrl?<img src={user.bannerUrl} alt="Ảnh bìa hồ sơ"/>:<div className="profile-banner-art" aria-hidden="true"><i/><i/><i/><span>GHIỀN AUDIO</span></div>}<button className="profile-photo-button" disabled={busy} onClick={()=>bannerInput.current?.click()}><Camera size={17}/>{user.bannerUrl?'Đổi ảnh bìa':'Thêm ảnh bìa'}</button></div>
      <div className="profile-summary"><div className="profile-avatar-wrap"><UserAvatar user={user} className="profile-avatar"/><button aria-label="Đổi ảnh đại diện" title="Đổi ảnh đại diện" disabled={busy} onClick={()=>avatarInput.current?.click()}><Camera size={18}/></button></div><div className="profile-identity"><span className="profile-eyebrow">HỒ SƠ CÁ NHÂN</span><h1>{user.name}<UserBadge role={user.role} badge={user.memberBadge}/></h1><p>{user.bio||'Mỗi câu chuyện, một chuyến đi.'}</p><span className="profile-joined"><CalendarDays size={14}/>Tham gia {dateLabel(user.createdAt)}</span></div><button className="button button-secondary profile-edit-trigger" disabled={busy} onClick={()=>{setName(user.name);setBio(user.bio||'');setEditing(!editing);setError('');}}><Pencil size={16}/>{editing?'Đóng chỉnh sửa':'Chỉnh sửa hồ sơ'}</button></div>
      <input className="sr-only" ref={avatarInput} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Chọn ảnh đại diện" onChange={event=>{void selectImage(event.target.files?.[0],'avatar');event.target.value='';}}/>
      <input className="sr-only" ref={bannerInput} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Chọn ảnh bìa" onChange={event=>{void selectImage(event.target.files?.[0],'banner');event.target.value='';}}/>
    </section>
    {preview&&<section className="profile-image-preview" aria-label="Xem trước ảnh hồ sơ"><div className={`profile-image-crop ${preview.kind}`}><img src={preview.url} alt={preview.kind==='avatar'?'Xem trước ảnh đại diện':'Xem trước ảnh bìa'}/></div><div><h2>{preview.kind==='avatar'?'Ảnh đại diện mới':'Ảnh bìa mới'}</h2><p>Ảnh được căn giữa và cắt vừa khung. Chỉ cập nhật khi bạn bấm lưu.</p><div className="button-row"><button className="button button-primary" disabled={busy} onClick={()=>void upload()}>{busy?'Đang tải lên…':'Lưu ảnh'}</button><button className="button button-secondary" disabled={busy} onClick={()=>setPreview(null)}>Hủy</button></div></div></section>}
    {error&&<Notice>{error}</Notice>}{message&&<p className="profile-feedback" role="status">{message}</p>}{profile.error&&<Notice>{profile.error}<button className="text-link" onClick={profile.reload}>Thử lại</button></Notice>}
    {editing&&<form className="profile-editor" onSubmit={event=>void save(event)}><header><h2>Chỉnh sửa hồ sơ</h2><button type="button" aria-label="Đóng chỉnh sửa" disabled={busy} onClick={()=>setEditing(false)}><X size={20}/></button></header><fieldset disabled={busy}><label>Tên hiển thị<input value={name} onChange={event=>setName(event.target.value)} onBlur={()=>setName(normalizeDisplayName(name))} aria-describedby="profile-name-help" required/></label><p id="profile-name-help">{displayNameLength(name)}/16 ký tự, không tính dấu cách. {name&&displayNameError(name)}</p><label>Giới thiệu<textarea value={bio} onChange={event=>setBio(event.target.value)} maxLength={300} rows={3} placeholder="Một vài dòng về bạn hoặc thể loại truyện bạn thích…"/></label><span className="profile-bio-count">{bio.length}/300</span><div className="button-row"><button className="button button-primary" disabled={Boolean(displayNameError(name))}>{busy?'Đang lưu…':'Lưu thay đổi'}</button>{user.avatarUrl&&<button type="button" className="button button-secondary" onClick={()=>void removeImage('avatar')}>Gỡ ảnh đại diện</button>}{user.bannerUrl&&<button type="button" className="button button-secondary" onClick={()=>void removeImage('banner')}>Gỡ ảnh bìa</button>}</div></fieldset></form>}
    <div className="profile-stats">{[{key:'saved',label:'Truyện đã lưu',icon:Library,href:'/library'},{key:'following',label:'Đang theo dõi',icon:Heart,href:'/following'},{key:'listened',label:'Truyện đã nghe',icon:BookOpen,href:'/history'},{key:'comments',label:'Bình luận',icon:MessageSquare,href:'/comments'}].map(item=><Link href={item.href} key={item.key}><item.icon size={21}/><strong>{profile.loading&&!profile.data?'…':profile.data?.stats[item.key as keyof ProfileData['stats']]||0}</strong><span>{item.label}</span></Link>)}</div>
    <div className="profile-tabs" role="group" aria-label="Nội dung hồ sơ"><button aria-pressed={tab==='overview'} onClick={()=>setTab('overview')}>Thông tin cá nhân</button><button aria-pressed={tab==='comments'} onClick={()=>setTab('comments')}>Bình luận của tôi</button></div>
    {tab==='overview'&&<MemberBadgePicker user={user} onSaved={refresh}/>} 
    {tab==='comments'?<CommentsSection mine onChanged={refresh}/>:<div className="profile-overview"><section className="profile-info-card"><h2>Thông tin tài khoản</h2><dl><div><dt>Tên hiển thị</dt><dd>{user.name}</dd></div><div><dt><Mail size={15}/>Email</dt><dd>{user.email}</dd></div><div><dt>Ngày tham gia</dt><dd>{dateLabel(user.createdAt)}</dd></div><div><dt>Vai trò</dt><dd>{user.role==='ADMIN'?'Quản trị viên':'Thành viên'}</dd></div></dl><button className="profile-logout" disabled={busy||logoutBusy} onClick={onLogout}><LogOut size={17}/>{logoutBusy?'Đang đăng xuất…':'Đăng xuất'}</button></section><section className="profile-info-card"><h2>Không gian nghe của bạn</h2><p>Tìm lại truyện đã lưu, tiếp tục chương đang nghe hoặc khám phá câu chuyện mới.</p><div className="profile-quick-links"><Link href="/library"><Library size={20}/><span>Thư viện và danh sách truyện</span></Link><Link href="/following"><Heart size={20}/><span>Truyện đang theo dõi</span></Link><Link href="/history"><BookOpen size={20}/><span>Lịch sử nghe</span></Link>{user.role==='ADMIN'&&<Link href="/admin"><Pencil size={20}/><span>Quản trị website</span></Link>}</div></section></div>}
  </div>;
}
