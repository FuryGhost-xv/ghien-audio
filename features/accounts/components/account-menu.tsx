'use client';
import Link from 'next/link';
import { useState } from 'react';
import { MobileSignIn } from './mobile-sign-in';
import { UserAvatar } from './user-identity';
import { LogOut, MessageSquare } from 'lucide-react';
import { Icon } from '../../../components/icons';
import { DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuLabel,DropdownMenuSeparator,DropdownMenuItem } from '../../../components/ui/dropdown-menu';
import { api, errorMessage } from '../../../shared/api/client';
import { selectDeviceIdentity } from '../client/device-identity';

type MenuUser={id:string;name:string;role?:string;avatarUrl?:string|null};
export function AccountMenu({user}:{user?:MenuUser|null}){
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState('');

 async function logout() {
  setBusy(true);
  setError('');
  try {
   await api('/api/auth/logout', {});
   selectDeviceIdentity('guest');
   window.location.reload();
  } catch (cause) {
   setError(errorMessage(cause));
   setBusy(false);
  }
 }

 if(!user)return <><Link className="account-button desktop-signin-link" href="/account" aria-label="Đăng nhập hoặc đăng ký" title="Đăng nhập hoặc đăng ký"><Icon name="user" size={19}/><span className="account-button-label">Đăng nhập</span></Link><MobileSignIn /></>;
 return <DropdownMenu><DropdownMenuTrigger asChild><button type="button" className="account-button user-account-trigger" aria-label={'Menu tài khoản của '+user.name} title={user.name}><UserAvatar user={user} className="account-menu-avatar"/><span className="account-button-label">{user.name}</span><Icon name="down" size={13}/></button></DropdownMenuTrigger>
  <DropdownMenuContent align="end" sideOffset={10} collisionPadding={12} className="user-account-menu" aria-label="Tài khoản người dùng">
   <DropdownMenuLabel className="user-account-summary"><span>Đang đăng nhập</span><strong>{user.name}</strong></DropdownMenuLabel><DropdownMenuSeparator/>
   <DropdownMenuItem asChild><Link href="/account"><Icon name="user" size={18}/>Hồ sơ người dùng</Link></DropdownMenuItem>
   <DropdownMenuItem asChild><Link href="/following"><Icon name="heart" size={18}/>Truyện đang theo dõi</Link></DropdownMenuItem>
   <DropdownMenuItem asChild><Link href="/comments"><MessageSquare size={18} aria-hidden="true"/>Bình luận</Link></DropdownMenuItem>
   {(user.role==='ADMIN'||user.role==='CONTRIBUTOR')&&<><DropdownMenuSeparator/><DropdownMenuItem asChild><Link href="/admin"><Icon name="grid" size={18}/>{user.role==='ADMIN'?'Quản trị website':'Khu cộng tác viên'}</Link></DropdownMenuItem></>}
   <DropdownMenuSeparator/>
   <DropdownMenuItem disabled={busy} onSelect={event => {
    event.preventDefault();
    void logout();
   }}>
    <LogOut size={18} aria-hidden="true" className="user-account-logout-color"/>
    <span className="user-account-logout-color">{busy ? 'Đang đăng xuất…' : 'Đăng xuất'}</span>
   </DropdownMenuItem>
   {error && <p className="inline-error user-account-error" role="alert">{error}</p>}
  </DropdownMenuContent>
 </DropdownMenu>;
}
