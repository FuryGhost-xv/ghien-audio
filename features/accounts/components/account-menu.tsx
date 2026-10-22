'use client';
import Link from 'next/link';
import { MobileSignIn } from './mobile-sign-in';
import { UserAvatar } from './user-identity';
import { MessageSquare } from 'lucide-react';
import { Icon } from '../../../components/icons';
import { DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuLabel,DropdownMenuSeparator,DropdownMenuItem } from '../../../components/ui/dropdown-menu';

type MenuUser={id:string;name:string;role?:string;avatarUrl?:string|null};
export function AccountMenu({user}:{user?:MenuUser|null}){
 if(!user)return <><Link className="account-button desktop-signin-link" href="/account" aria-label="Đăng nhập hoặc đăng ký" title="Đăng nhập hoặc đăng ký"><Icon name="user" size={19}/><span className="account-button-label">Đăng nhập</span></Link><MobileSignIn /></>;
 return <DropdownMenu><DropdownMenuTrigger asChild><button type="button" className="account-button user-account-trigger" aria-label={'Menu tài khoản của '+user.name} title={user.name}><UserAvatar user={user} className="account-menu-avatar"/><span className="account-button-label">{user.name}</span><Icon name="down" size={13}/></button></DropdownMenuTrigger>
  <DropdownMenuContent align="end" sideOffset={10} collisionPadding={12} className="user-account-menu" aria-label="Tài khoản người dùng">
   <DropdownMenuLabel className="user-account-summary"><span>Đang đăng nhập</span><strong>{user.name}</strong></DropdownMenuLabel><DropdownMenuSeparator/>
   <DropdownMenuItem asChild><Link href="/account"><Icon name="user" size={18}/>Hồ sơ người dùng</Link></DropdownMenuItem>
   <DropdownMenuItem asChild><Link href="/following"><Icon name="heart" size={18}/>Truyện đang theo dõi</Link></DropdownMenuItem>
   <DropdownMenuItem asChild><Link href="/comments"><MessageSquare size={18} aria-hidden="true"/>Bình luận</Link></DropdownMenuItem>
   {user.role==='ADMIN'&&<><DropdownMenuSeparator/><DropdownMenuItem asChild><Link href="/admin"><Icon name="grid" size={18}/>Quản trị website</Link></DropdownMenuItem></>}
  </DropdownMenuContent>
 </DropdownMenu>;
}
