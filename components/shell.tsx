'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { BrandMark, Icon, type IconName } from './icons';
import { HeaderGenres } from './header-genres';
import { SearchSuggestions } from './search-suggestions';
import { GlobalPlayer } from './player';
import { useResource } from './api';
import { PlayerProvider } from './player-context';

const nav: { href: string; label: string; icon: IconName }[] = [
  { href: '/', label: 'Trang chủ', icon: 'home' },
  { href: '/search', label: 'Tìm kiếm', icon: 'search' },
  { href: '/library', label: 'Thư viện', icon: 'library' },
  { href: '/following', label: 'Theo dõi', icon: 'heart' },
  { href: '/history', label: 'Lịch sử nghe', icon: 'history' },
];
export function Shell({ children }: { children: ReactNode }) {
  const {data:session}=useResource<{user:{id:string;name:string;role?:string}|null}>('/api/auth/session');
  const pathname = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarPeek, setSidebarPeek] = useState(false);
  const sidebarToggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    try { setSidebarCollapsed(localStorage.getItem('ghien-sidebar-collapsed') === 'true'); } catch { /* Storage may be disabled. */ }
  }, []);
  useEffect(()=>{
    if(!session)return;
    try{const identity=session.user?.id||'guest',previous=localStorage.getItem('ghien-audio:identity:v1')||'guest';if(identity!==previous){localStorage.setItem('ghien-audio:identity:v1',identity);window.location.reload();}}catch{}
  },[session]);
  function toggleSidebar() {
    const next = !sidebarCollapsed || sidebarPeek;
    setSidebarCollapsed(next);
    setSidebarPeek(false);
    try { localStorage.setItem('ghien-sidebar-collapsed', String(next)); } catch { /* Keep the current layout usable. */ }
  }
  const isAdmin = pathname.startsWith('/admin');
  function search(event: FormEvent) {
    event.preventDefault();
    router.push(`/search?q=${encodeURIComponent(query)}`);
  }
  return (
    <PlayerProvider>
      <a className="skip-link" href="#main-content">
        Bỏ qua điều hướng
      </a>
      <div className={`app-shell ${isAdmin ? 'admin-mode' : ''} ${sidebarCollapsed ? 'sidebar-collapsed' : ''} ${sidebarCollapsed && sidebarPeek ? 'sidebar-peeking' : ''}`}>
        <div
          className="sidebar-hover-zone"
          onPointerLeave={() => setSidebarPeek(false)}
          onFocusCapture={(event) => { if (sidebarCollapsed && (event.target as HTMLElement) !== sidebarToggle.current && !(event.target as HTMLElement).closest('.sidebar-icon-rail')) setSidebarPeek(true); }}
          onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setSidebarPeek(false); }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && sidebarCollapsed) {
              setSidebarPeek(false);
              sidebarToggle.current?.focus();
            }
          }}
        >
          {sidebarCollapsed && <div
            className="sidebar-edge-trigger"
            aria-hidden="true"
            onPointerEnter={(event) => { if (event.pointerType !== 'touch') setSidebarPeek(true); }}
          />}
          <nav className="sidebar-icon-rail" aria-label="Điều hướng thu gọn" inert={!sidebarCollapsed || sidebarPeek}>
            {[...nav, { href: '/search?browse=genres', label: 'Thể loại', icon: 'grid' as const }].map(item => (
              <Link key={item.href} href={item.href} title={item.label} aria-label={item.label}
                className={`rail-link ${pathname === item.href ? 'active' : ''}`}>
                <Icon name={item.icon} size={21} />
              </Link>
            ))}
          </nav>
          <button
            type="button"
            className="sidebar-edge-toggle"
            ref={sidebarToggle}
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed && !sidebarPeek ? 'Hiện thanh bên' : 'Ẩn thanh bên'}
            title={sidebarCollapsed && !sidebarPeek ? 'Hiện thanh bên' : 'Ẩn thanh bên'}
            aria-expanded={!sidebarCollapsed || sidebarPeek}
            aria-controls="desktop-sidebar"
          >
            <svg className="sidebar-edge-shape" viewBox="0 0 22 80" aria-hidden="true">
              <path d="M1.5 0 C1.5 14 5 20 10 28 L18 36 Q22 40 18 44 L10 52 C5 60 1.5 66 1.5 80 L0 80 L0 0 Z" fill="var(--background-secondary)" />
              <path d="M1.5 0 C1.5 14 5 20 10 28 L18 36 Q22 40 18 44 L10 52 C5 60 1.5 66 1.5 80" fill="none" stroke="var(--border)" strokeWidth="1" />
            </svg>
            <ChevronLeft className="sidebar-edge-chevron" size={14} aria-hidden="true" />
          </button>
        <aside id="desktop-sidebar" className="sidebar" inert={sidebarCollapsed && !sidebarPeek}>
          <Link href="/" className="brand" aria-label="Ghiền Audio — Trang chủ">
            <BrandMark />
            <span>
              ghiền<span className="brand-secondary">audio</span>
              <span className="brand-dot">.</span>
            </span>
          </Link>
          <span className="nav-caption">KHÔNG GIAN NGHE CỦA BẠN</span>
          <nav aria-label="Điều hướng chính">
            {nav.slice(0, 2).map((item) => (
              <Link
                key={item.href}
                className={`nav-link ${pathname === item.href ? 'active' : ''}`}
                href={item.href}
              >
                <Icon name={item.icon} />
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="sidebar-divider" />
          <span className="nav-caption">BỘ SƯU TẬP CÁ NHÂN</span>
          <nav aria-label="Bộ sưu tập">
            {nav.slice(2).map((item) => (
              <Link
                key={item.href}
                className={`nav-link ${pathname === item.href ? 'active' : ''}`}
                href={item.href}
              >
                <Icon name={item.icon} />
                {item.label}
              </Link>
            ))}
            <Link href="/search?browse=genres" className="nav-link">
              <Icon name="grid" />
              Thể loại
            </Link>
          </nav>
          {session?.user?.role==='ADMIN'&&<Link href="/admin" className={`nav-link ${isAdmin?'active':''}`}><Icon name="grid"/>Quản trị website</Link>}<div className="sidebar-bottom">
            <div className="listening-note">
              <Icon name="headphones" size={22} />
              <strong>
                Đeo tai nghe.
                <br />
                Mở một thế giới.
              </strong>
              <p>Mỗi câu chuyện, một chuyến đi.</p>
            </div>
          </div>
        </aside>
        </div>
        <div className="main-column">
          <header className="topbar">
<Link href="/" className="mobile-brand" aria-label="Ghiền Audio — Trang chủ">ghiền audio<span>.</span></Link>
            <div className="topbar-identity">
            <Link href="/" className="brand topbar-brand" aria-label="Ghiền Audio — Trang chủ">
              <BrandMark />
              <span>ghiền<span className="brand-secondary">audio</span><span className="brand-dot">.</span></span>
            </Link>
            <span className="topbar-context">
              {isAdmin ? 'Ghiền Audio / Quản trị' : 'Dành một chút thời gian cho trí tưởng tượng.'}
            </span>
            </div>
            <HeaderGenres />
            <form onSubmit={search} className="topbar-search" role="search">
              <Icon name="search" size={17} />
              <SearchSuggestions label="Tìm truyện, tác giả" placeholder="Tìm truyện, tác giả…" value={query} onChange={setQuery} />
            </form>
            <Link className="mobile-search-link" href="/search" aria-label="Mở tìm kiếm">
              <Icon name="search" size={21} />
            </Link>
            <Link className="account-button" href="/account" aria-label={session?.user ? 'Tài khoản của '+session.user.name : 'Đăng nhập hoặc đăng ký'} title={session?.user?.name || 'Đăng nhập hoặc đăng ký'}>
              <Icon name="user" size={19} /><span className="account-button-label">{session?.user ? 'Tài khoản' : 'Đăng nhập'}</span>
            </Link>
          </header>
          <main
            id="main-content"
            className={isAdmin ? 'main-content admin-content' : 'main-content'}
          >
            {children}
          </main>
          <footer className="site-footer">
            <span>ghiền audio.</span>
            <p>Một câu chuyện hay. Một trải nghiệm nghe trọn vẹn.</p>
          </footer>
        </div>
      </div>
      <GlobalPlayer />
      <nav className="mobile-nav" aria-label="Điều hướng di động">
        {[...nav.slice(0, 4), { href: '/account', label: 'Tài khoản', icon: 'user' as const }].map(
          (item) => (
            <Link
              key={item.href}
              className={pathname === item.href ? 'active' : ''}
              href={item.href}
            >
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
            </Link>
          ),
        )}
      </nav>
    </PlayerProvider>
  );
}
