'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';
import { AccountView } from './account';
import { BrandMark } from '../../../components/icons';
import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogClose } from '../../../components/ui/dialog';

export function MobileSignIn() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><button type="button" className="mobile-signin-trigger">Đăng nhập</button></DialogTrigger>
    <DialogContent className="mobile-auth-modal" aria-describedby={undefined} showCloseButton={false}>
      <DialogTitle className="brand"><BrandMark /><span>ghiền audio<span className="brand-dot">.</span></span></DialogTitle>
      <DialogClose className="mobile-panel-close" aria-label="Đóng đăng nhập"><X size={20} /></DialogClose>
      <AccountView />
    </DialogContent>
  </Dialog>;
}
