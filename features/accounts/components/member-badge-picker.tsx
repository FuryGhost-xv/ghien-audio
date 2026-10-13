'use client';
import { useId, useState } from 'react';
import { Check, Tags } from 'lucide-react';
import { MEMBER_BADGES, memberBadge, type MemberBadgeId } from '../domain/member-badges';
import { api, errorMessage } from '../../../shared/api/client';
import { UserBadge } from './user-identity';
import { type ProfileUser } from '../types';

export function MemberBadgePicker({user,onSaved}:{user:ProfileUser;onSaved:()=>void}) {
  const [open,setOpen]=useState(false),[selected,setSelected]=useState<MemberBadgeId>(memberBadge(user.memberBadge).id);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  const groupId=useId();
  async function save(){setBusy(true);setError('');setMessage('');try{await api('/api/profile/badge',{badge:selected});setOpen(false);setMessage('Đã đổi nhãn cá nhân.');onSaved();}catch(cause){setError(errorMessage(cause));}finally{setBusy(false);}}
  return <section className="profile-badge-picker" aria-label="Nhãn cá nhân"><header><div><h2><Tags size={19}/>Nhãn cá nhân</h2><p>Chọn nhãn thể hiện sở thích của bạn. Nhãn hiện cạnh tên trong hồ sơ và bình luận.</p></div><button type="button" className="button button-secondary" disabled={busy} aria-expanded={open} aria-controls={open?groupId:undefined} onClick={()=>{setSelected(memberBadge(user.memberBadge).id);setOpen(!open);setError('');setMessage('');}}>{open?'Đóng':'Đổi nhãn'}</button></header>
    <div className="profile-badge-preview"><span>{open?'Xem trước':'Đang sử dụng'}</span><strong>{user.name}</strong><UserBadge role={user.role} badge={open?selected:user.memberBadge}/></div>
    {open&&<div id={groupId}><fieldset className="member-badge-options" disabled={busy}><legend>Chọn một nhãn</legend>{MEMBER_BADGES.map(item=><label className={`member-badge-option badge-tone-${item.tone} ${selected===item.id?'is-selected':''}`} key={item.id}><input type="radio" name={groupId} value={item.id} checked={selected===item.id} onChange={()=>setSelected(item.id)}/><span>{item.label}</span>{selected===item.id&&<Check size={14} aria-hidden="true"/>}</label>)}</fieldset>{user.role==='ADMIN'&&<p className="member-badge-help">Nhãn Admin được giữ bên cạnh nhãn cá nhân của bạn.</p>}<div className="button-row"><button type="button" className="button button-primary" disabled={busy||selected===memberBadge(user.memberBadge).id} onClick={()=>void save()}>{busy?'Đang lưu…':'Lưu nhãn'}</button><button type="button" className="button button-secondary" disabled={busy} onClick={()=>{setOpen(false);setError('');}}>Hủy</button></div></div>}
    {error&&<p className="member-badge-error" role="alert">{error}</p>}{message&&<p className="profile-feedback" role="status">{message}</p>}
  </section>;
}
