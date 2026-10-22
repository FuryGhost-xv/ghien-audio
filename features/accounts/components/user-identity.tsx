'use client';

import { useState } from 'react';
import { memberBadge } from '../domain/member-badges';

export function UserBadge({role,badge}:{role?:string;badge?:string}) {
  const item=memberBadge(badge);
  return <>{role==='ADMIN'&&<span className="user-badge user-badge-admin">Admin</span>}{item.id!=='none'&&<span className={`user-badge badge-tone-${item.tone}`}>{item.label}</span>}</>;
}

export function UserAvatar({user,className=''}:{user:{name:string;avatarUrl?:string|null};className?:string}) {
  const [failed,setFailed]=useState('');
  return <span className={`user-avatar ${className}`}>{user.avatarUrl&&failed!==user.avatarUrl?<img src={user.avatarUrl} alt={`Ảnh đại diện ${user.name}`} loading="lazy" onError={()=>setFailed(user.avatarUrl!)}/>:<span aria-hidden="true">{Array.from(user.name.trim())[0]?.toLocaleUpperCase('vi')||'G'}</span>}</span>;
}
