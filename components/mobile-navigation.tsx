'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Menu, SlidersHorizontal, X } from 'lucide-react';
import { BrandMark, Icon, type IconName } from './icons';
import { useResource } from '../shared/hooks/use-resource';
import { CatalogFilterForm } from '../features/catalog/components/catalog-filter-form';
import { parseCatalogFilters,catalogFilterParams,emptyFilters,type CatalogFilters } from '../features/catalog/domain/catalog-filters';
import { type Novel } from '../features/novels/types';
import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogClose } from './ui/dialog';

export function MobileHeaderMenu() {
  const [open, setOpen] = useState(false);
  const items: { href: string; label: string; icon: IconName }[] = [
    { href: '/', label: 'Trang chủ', icon: 'home' },
    { href: '/search', label: 'Tất cả truyện', icon: 'search' },
    { href: '/search?browse=genres', label: 'Thể loại', icon: 'grid' },
    { href: '/library', label: 'Thư viện', icon: 'library' },
    { href: '/history', label: 'Lịch sử nghe', icon: 'history' },
    { href: '/following', label: 'Đang theo dõi', icon: 'heart' },
    { href: '/account', label: 'Hồ sơ cá nhân', icon: 'user' },
  ];
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><button type="button" className="mobile-menu-trigger" aria-label="Mở menu"><Menu size={24} /></button></DialogTrigger>
    <DialogContent className="mobile-menu-panel" aria-describedby={undefined} showCloseButton={false}>
      <div className="mobile-panel-heading"><DialogTitle className="brand"><BrandMark /><span>ghiền audio<span className="brand-dot">.</span></span></DialogTitle><DialogClose className="mobile-panel-close" aria-label="Đóng menu"><X size={20} /></DialogClose></div>
      <nav aria-label="Menu điện thoại">{items.map(item => <Link prefetch={false} key={item.href} href={item.href} onClick={() => setOpen(false)}><Icon name={item.icon} size={19} />{item.label}<Icon name="chevron" size={15} /></Link>)}</nav>
    </DialogContent>
  </Dialog>;
}

function MobileFilter() {
 const [open,setOpen]=useState(false),[initial,setInitial]=useState<CatalogFilters>(emptyFilters);
 const router=useRouter();
 const {data,error,reload}=useResource<{novels:Novel[]}>('/api/catalog');
 const genres=[...new Set((data?.novels||[]).flatMap(n=>n.genres))];
 function changeOpen(value:boolean){if(value)setInitial(window.location.pathname==='/search'?parseCatalogFilters(new URLSearchParams(window.location.search)):emptyFilters);setOpen(value);}
 return <Dialog open={open} onOpenChange={changeOpen}><DialogTrigger asChild><button type="button" className="mobile-nav-item"><SlidersHorizontal size={21}/><span>Lọc truyện</span></button></DialogTrigger>
  <DialogContent className="mobile-filter-panel" aria-describedby={undefined} showCloseButton={false}><div className="mobile-panel-heading"><DialogTitle><SlidersHorizontal size={19}/> BỘ LỌC TRUYỆN</DialogTitle><DialogClose className="mobile-panel-close" aria-label="Đóng bộ lọc"><X size={19}/></DialogClose></div>
   {open&&<CatalogFilterForm compact initial={initial} genres={genres} onApply={filters=>{const params=catalogFilterParams(filters);router.push('/search'+(params.size?'?'+params:''));setOpen(false);}}/>}
   {error&&<p role="alert">Chưa tải được thể loại. <button type="button" className="text-button" onClick={reload}>Thử lại</button></p>}
  </DialogContent>
 </Dialog>;
}

export function MobileNavigation() {
  const pathname = usePathname();
  return <nav className="mobile-nav mobile-dock" aria-label="Điều hướng di động">
    <MobileFilter />
    <Link prefetch={false} href="/history" className={`mobile-nav-item ${pathname === '/history' ? 'active' : ''}`}><Icon name="history" size={21} /><span>Lịch sử</span></Link>
    <Link prefetch={false} href="/" className={`mobile-nav-item mobile-home ${pathname === '/' ? 'active' : ''}`} aria-label="Trang chủ" aria-current={pathname === '/' ? 'page' : undefined}><span className="mobile-home-disc"><Icon name="home" size={27} /></span></Link>
    <Link prefetch={false} href="/following" className={`mobile-nav-item ${pathname === '/following' ? 'active' : ''}`}><Icon name="heart" size={21} /><span>Theo dõi</span></Link>
    <Link prefetch={false} href="/account" className={`mobile-nav-item ${pathname === '/account' ? 'active' : ''}`}><Icon name="user" size={21} /><span>Tài khoản</span></Link>
  </nav>;
}
