'use client';
import { ProfileView } from './profile';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../../../shared/api/client';
import { useResource } from '../../../shared/hooks/use-resource';
import { Icon } from '../../../components/icons';
import { Loading, Notice } from '../../../components/feedback';
import { DISPLAY_NAME_LIMIT, normalizeDisplayName, displayNameLength, displayNameError } from '../domain/display-name';
import { selectDeviceIdentity } from '../client/device-identity';
type User={id:string;email:string;name:string;createdAt:string;role?:string;bio?:string;avatarUrl?:string|null;bannerUrl?:string|null};
export function AccountView(){
 const {data,loading,error,reload}=useResource<{user:User|null}>('/api/auth/session');
 const [mode,setMode]=useState<'login'|'register'>('login');
 const [name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState('');
 const [visible,setVisible]=useState(false),[remember,setRemember]=useState(false),[importGuest,setImportGuest]=useState(false);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const nameIssue=displayNameError(name),nameCount=displayNameLength(name);
 function changeMode(next:'login'|'register'){setMode(next);setPassword('');setConfirm('');setMessage('');setImportGuest(next==='register');}
 async function submit(event:FormEvent){event.preventDefault();setMessage('');if(mode==='register'){const normalized=normalizeDisplayName(name);setName(normalized);if(nameIssue){setMessage(nameIssue);return;}}if(mode==='register'&&password!==confirm){setMessage('Mật khẩu nhập lại chưa khớp.');return;}setBusy(true);
  try{const result=await api<{user:User}>('/api/auth/'+mode,{name:normalizeDisplayName(name),email,password,remember,importGuest});selectDeviceIdentity(result.user.id,importGuest);window.location.reload();}catch(cause){setMessage(errorMessage(cause));setBusy(false);}
 }
 async function logout(){setBusy(true);setMessage('');try{await api('/api/auth/logout',{});selectDeviceIdentity('guest');window.location.reload();}catch(cause){setMessage(errorMessage(cause));setBusy(false);}}
 if(loading)return <div className="page-stack narrow-page"><Loading/></div>;
 if(error)return <div className="page-stack narrow-page"><Notice>{error} <button className="text-button" onClick={reload}>Thử lại</button></Notice></div>;
 if(data?.user)return <><ProfileView initialUser={data.user} onLogout={()=>void logout()} busy={busy}/>{message&&<Notice>{message}</Notice>}</>;
 return <div className="page-stack auth-page">
  <header className="page-heading"><span className="eyebrow">TÀI KHOẢN GHIỀN AUDIO</span><h1>{data?.user?'Chào '+data.user.name:mode==='login'?'Chào mừng trở lại':'Tạo tài khoản'}</h1><p>Thư viện đồng bộ theo tài khoản. Tiến độ đang nghe được lưu trên thiết bị này.</p></header>
  <section className="panel auth-card">
   <div className="auth-tabs" role="group" aria-label="Chọn đăng nhập hoặc đăng ký"><button type="button" aria-pressed={mode==='login'} onClick={()=>changeMode('login')} disabled={busy}>Đăng nhập</button><button type="button" aria-pressed={mode==='register'} onClick={()=>changeMode('register')} disabled={busy}>Đăng ký</button></div>
   <form onSubmit={submit}><fieldset disabled={busy}>
    {mode==='register'&&<><label className="auth-field">Tên hiển thị<input autoComplete="nickname" value={name} onChange={e=>setName(e.target.value)} onBlur={()=>setName(normalizeDisplayName(name))} required aria-describedby="display-name-help display-name-count" aria-invalid={Boolean(name&&nameIssue)} placeholder="Bạn muốn được gọi là gì?"/></label><div className="auth-name-help"><p id="display-name-help">2–16 ký tự, không tính dấu cách. Tự bỏ dấu cách ở đầu và cuối.</p><span id="display-name-count">{nameCount}/{DISPLAY_NAME_LIMIT}</span></div>{name&&nameIssue&&<p className="inline-error auth-name-error" role="alert">{nameIssue}</p>}</>}
    <label className="auth-field">Email<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} maxLength={254} required placeholder="ban@example.com"/></label>
    <label className="auth-field">Mật khẩu<span className="auth-password"><input aria-label="Mật khẩu" type={visible?'text':'password'} autoComplete={mode==='register'?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)} minLength={mode==='register'?12:1} maxLength={128} required aria-describedby={mode==='register'?'password-help':undefined}/><button type="button" aria-label={visible?'Ẩn mật khẩu':'Hiện mật khẩu'} aria-pressed={visible} onClick={()=>setVisible(!visible)}>{visible?'Ẩn':'Hiện'}</button></span></label>
    {mode==='register'&&<><p id="password-help" className="auth-help">Ít nhất 12 ký tự. Bạn có thể dùng một câu dễ nhớ.</p><label className="auth-field">Nhập lại mật khẩu<input type={visible?'text':'password'} autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} minLength={12} maxLength={128} required/></label></>}
    {mode==='login'&&<div className="auth-forgot-row"><Link href="/forgot-password" className="text-link">Quên mật khẩu?</Link></div>}
    <label className="auth-check"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/>Ghi nhớ đăng nhập trong 30 ngày</label>
    <label className="auth-check"><input type="checkbox" checked={importGuest} onChange={e=>setImportGuest(e.target.checked)}/>Thêm thư viện của khách và giữ tiến độ trên thiết bị này</label>
    {message&&<p className="inline-error auth-error" role="alert">{message}</p>}
    <button className="button button-primary auth-submit" type="submit" disabled={mode==='register'&&Boolean(nameIssue)}>{busy?'Đang xử lý…':mode==='register'?'Tạo tài khoản':'Đăng nhập'}</button>
   </fieldset></form>
   <p className="auth-switch">{mode==='login'?'Chưa có tài khoản?':'Đã có tài khoản?'} <button className="text-button" disabled={busy} onClick={()=>changeMode(mode==='login'?'register':'login')}>{mode==='login'?'Đăng ký ngay':'Đăng nhập'}</button></p>
  </section>
  {!data?.user&&<Link className="text-link auth-guest-link" href="/">Tiếp tục nghe với tư cách khách<Icon name="arrow" size={16}/></Link>}
 </div>;
}
