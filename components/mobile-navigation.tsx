'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Menu, SlidersHorizontal, X } from 'lucide-react';
import { BrandMark, Icon, type IconName } from './icons';
import { useResource } from '../shared/hooks/use-resource';
import { type Novel } from '../features/novels/types';
import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogClose } from './ui/dialog';

export function MobileHeaderMenu({ isAdmin }: { isAdmin: boolean }) {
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
  if (isAdmin) items.push({ href: '/admin', label: 'Quản trị website', icon: 'grid' });
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><button type="button" className="mobile-menu-trigger" aria-label="Mở menu"><Menu size={24} /></button></DialogTrigger>
    <DialogContent className="mobile-menu-panel" aria-describedby={undefined} showCloseButton={false}>
      <div className="mobile-panel-heading"><DialogTitle className="brand"><BrandMark /><span>ghiền audio<span className="brand-dot">.</span></span></DialogTitle><DialogClose className="mobile-panel-close" aria-label="Đóng menu"><X size={20} /></DialogClose></div>
      <nav aria-label="Menu điện thoại">{items.map(item => <Link key={item.href} href={item.href} onClick={() => setOpen(false)}><Icon name={item.icon} size={19} />{item.label}<Icon name="chevron" size={15} /></Link>)}</nav>
    </DialogContent>
  </Dialog>;
}

function MobileFilter() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('recent');
  const router = useRouter();
  const { data, loading, error, reload } = useResource<{ novels: Novel[] }>('/api/catalog');
  const genres = [...new Set((data?.novels || []).flatMap(novel => novel.genres))].sort((a, b) => a.localeCompare(b, 'vi'));
  function submit(event: FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (genre) params.set('genre', genre);
    if (status) params.set('status', status);
    if (sort !== 'recent') params.set('sort', sort);
    router.push(`/search${params.size ? `?${params}` : ''}`);
    setOpen(false);
  }
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><button type="button" className="mobile-nav-item"><SlidersHorizontal size={21} /><span>Lọc truyện</span></button></DialogTrigger>
    <DialogContent className="mobile-filter-panel" aria-describedby={undefined} showCloseButton={false}>
      <div className="mobile-panel-heading"><DialogTitle><SlidersHorizontal size={19} /> BỘ LỌC TRUYỆN</DialogTitle><DialogClose className="mobile-panel-close" aria-label="Đóng bộ lọc"><X size={19} /></DialogClose></div>
      <form onSubmit={submit}>
        <div className="mobile-filter-body">
          <label className="mobile-filter-query">TÊN TRUYỆN, TÁC GIẢ<input value={query} onChange={event => setQuery(event.target.value)} placeholder="Nhập từ khóa…" /></label>
          <div className="mobile-filter-selects"><label>Trạng thái<select value={status} onChange={event => setStatus(event.target.value)}><option value="">Tất cả</option><option value="ONGOING">Đang ra</option><option value="COMPLETED">Trọn bộ</option><option value="PAUSED">Tạm dừng</option></select></label><label>Sắp xếp<select value={sort} onChange={event => setSort(event.target.value)}><option value="recent">Mới cập nhật</option><option value="popular">Nghe nhiều</option><option value="title">Tên A–Z</option></select></label></div>
          <fieldset className="mobile-genre-options"><legend>THỂ LOẠI</legend><button type="button" aria-pressed={!genre} onClick={() => setGenre('')}>Tất cả</button>{genres.map(name => <button key={name} type="button" aria-pressed={genre === name} onClick={() => setGenre(name)}>{name}</button>)}</fieldset>
          {loading && <p role="status">Đang tải thể loại…</p>}{error && <p role="alert">Chưa tải được thể loại. <button type="button" className="text-button" onClick={reload}>Thử lại</button></p>}
        </div>
        <div className="mobile-filter-footer"><button type="submit" className="button button-primary">Tìm truyện</button><button type="button" className="button button-secondary" onClick={() => { setQuery(''); setGenre(''); setStatus(''); setSort('recent'); }}>Đặt lại</button></div>
      </form>
    </DialogContent>
  </Dialog>;
}

export function MobileNavigation() {
  const pathname = usePathname();
  return <nav className="mobile-nav mobile-dock" aria-label="Điều hướng di động">
    <MobileFilter />
    <Link href="/history" className={`mobile-nav-item ${pathname === '/history' ? 'active' : ''}`}><Icon name="history" size={21} /><span>Lịch sử</span></Link>
    <Link href="/" className={`mobile-nav-item mobile-home ${pathname === '/' ? 'active' : ''}`} aria-label="Trang chủ" aria-current={pathname === '/' ? 'page' : undefined}><span className="mobile-home-disc"><Icon name="home" size={27} /></span></Link>
    <Link href="/following" className={`mobile-nav-item ${pathname === '/following' ? 'active' : ''}`}><Icon name="heart" size={21} /><span>Theo dõi</span></Link>
    <Link href="/account" className={`mobile-nav-item ${pathname === '/account' ? 'active' : ''}`}><Icon name="user" size={21} /><span>Tài khoản</span></Link>
  </nav>;
}
