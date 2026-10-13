'use client';
import Link from 'next/link';
import {useEffect,useState,useRef,type FormEvent} from 'react';
import { api, errorMessage } from '../../../shared/api/client';
import {Icon} from '../../../components/icons';
export function PasswordRecovery({reset=false}:{reset?:boolean}){
 const opened=useRef(false);
 const [email,setEmail]=useState(''),[token,setToken]=useState(''),[ready,setReady]=useState(!reset);
 const [password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[visible,setVisible]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[sent,setSent]=useState(false),[done,setDone]=useState(false);
 const [cooldown,setCooldown]=useState(0),[deadline,setDeadline]=useState(0);
 useEffect(()=>{if(!reset||opened.current)return;opened.current=true;const value=new URLSearchParams(window.location.hash.slice(1)).get('token')||'';setToken(/^[a-f0-9]{64}$/.test(value)?value:'');window.history.replaceState(null,'',window.location.pathname);setReady(true);},[reset]);
 useEffect(()=>{if(!deadline)return;const update=()=>setCooldown(Math.max(0,Math.ceil((deadline-Date.now())/1000)));update();const timer=window.setInterval(update,1000);return()=>window.clearInterval(timer);},[deadline]);
 async function submit(event:FormEvent){event.preventDefault();setError('');if(reset&&password!==confirm){setError('Mật khẩu nhập lại chưa khớp.');return;}setBusy(true);
  try{await api(reset?'/api/auth/reset-password':'/api/auth/forgot-password',reset?{token,password}:{email});if(reset){setPassword('');setConfirm('');setToken('');setDone(true);}else{setSent(true);setDeadline(Date.now()+60000);}}catch(cause){setError(errorMessage(cause));}finally{setBusy(false);}
 }
 const invalid=reset&&ready&&!token&&!done;
 return <div className="page-stack auth-page recovery-page">
  <header className="page-heading"><span className="eyebrow">TÀI KHOẢN GHIỀN AUDIO</span><h1>{done?'Đã đổi mật khẩu':reset?'Tạo mật khẩu mới':'Quên mật khẩu?'}</h1><p>{done?'Bạn có thể tiếp tục nghe với mật khẩu mới.':reset?'Đặt mật khẩu mới cho tài khoản của bạn.':'Nhập email đã dùng để đăng ký tài khoản.'}</p></header>
  <section className="panel auth-card">
   <div className="auth-profile-icon"><Icon name="user" size={26}/></div>
   {done?<div className="recovery-success" role="status"><p>Mật khẩu đã được cập nhật. Các phiên đăng nhập cũ đã kết thúc để bảo vệ tài khoản của bạn.</p><a className="button button-primary auth-submit" href="/account">Đăng nhập lại</a></div>:invalid?<div><p className="inline-error" role="alert">Link không hợp lệ hoặc đã bị thiếu. Hãy mở lại link trong email hoặc yêu cầu một link mới.</p><Link className="button button-primary auth-submit" href="/forgot-password">Yêu cầu link mới</Link></div>:!ready?<p role="status">Đang mở link…</p>:<>
    {sent&&<div className="recovery-notice" role="status"><strong>Kiểm tra hộp thư của bạn</strong><p>Nếu email này đã đăng ký, bạn sẽ nhận được link đặt lại mật khẩu. Hãy kiểm tra cả thư mục spam.</p></div>}
    <form onSubmit={submit}><fieldset disabled={busy}>
     {reset?<><label className="auth-field">Mật khẩu mới<span className="auth-password"><input type={visible?'text':'password'} autoComplete="new-password" minLength={12} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)} required aria-describedby="reset-password-help"/><button type="button" onClick={()=>setVisible(!visible)} aria-label={visible?'Ẩn mật khẩu':'Hiện mật khẩu'} aria-pressed={visible}>{visible?'Ẩn':'Hiện'}</button></span></label><p className="auth-help" id="reset-password-help">Ít nhất 12 ký tự. Bạn có thể dùng một câu dễ nhớ.</p><label className="auth-field">Nhập lại mật khẩu mới<input type={visible?'text':'password'} autoComplete="new-password" minLength={12} maxLength={128} value={confirm} onChange={e=>setConfirm(e.target.value)} required/></label></>:<label className="auth-field">Email đăng ký<input type="email" autoComplete="email" maxLength={254} value={email} onChange={e=>{setEmail(e.target.value);setSent(false);}} required placeholder="ban@example.com"/></label>}
     {error&&<p className="inline-error auth-error" role="alert">{error}{reset&&<><br/><Link className="text-link" href="/forgot-password">Yêu cầu link mới</Link></>}</p>}
     <button type="submit" className="button button-primary auth-submit" disabled={busy||(!reset&&cooldown>0)}>{busy?'Đang xử lý…':reset?'Lưu mật khẩu mới':cooldown>0?`Gửi lại sau ${cooldown}s`:sent?'Gửi lại link':'Gửi link đặt lại mật khẩu'}</button>
    </fieldset></form>
    <p className="recovery-footnote">{reset?'Link có hiệu lực trong 30 phút và chỉ sử dụng được một lần.':'Bạn cần truy cập được hộp thư này để lấy lại tài khoản.'}</p>
   </>}
  </section>
  {!done&&<Link href="/account" className="text-link auth-guest-link">Quay lại đăng nhập</Link>}
 </div>;
}
