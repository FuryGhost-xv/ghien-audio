'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { api, errorMessage, useResource } from './api';
import { Icon } from './icons';
import { Loading, Notice } from './ui';

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const session = useResource<{ user: { email: string; role: string } | null }>(
    `/api/auth/session?route=${encodeURIComponent(pathname)}`,
  );
  const [error, setError] = useState('');
  if (pathname === '/admin/login') return <>{children}</>;
  if (session.loading) return <Loading label="Đang kiểm tra phiên biên tập…" />;
  if (!session.data?.user || !['ADMIN', 'EDITOR'].includes(session.data.user.role))
    return (
      <div className="narrow-page">
        <header className="page-heading">
          <span className="eyebrow">GHIỀN AUDIO / PRODUCTION STUDIO</span>
          <h1>Không gian sáng tạo</h1>
          <p>Nhập nội dung, biên tập và đưa câu chuyện đến với người nghe.</p>
        </header>
        {session.error && <Notice>{session.error}</Notice>}
        <div className="panel access-panel">
          <Icon name="settings" size={34} />
          <h2>Đăng nhập để tiếp tục</h2>
          <p>Khu vực này dành cho quản trị viên và biên tập viên.</p>
          <Link href="/admin/login" className="button button-primary">
            Đăng nhập Studio
            <Icon name="arrow" size={17} />
          </Link>
        </div>
      </div>
    );
  const links = [
    { href: '/admin', label: 'Nội dung', icon: 'library' as const },
    { href: '/admin/novels/new', label: 'Thêm truyện', icon: 'plus' as const },
    { href: '/admin/voice', label: 'Text → Voice', icon: 'headphones' as const },
    { href: '/admin/jobs', label: 'Hàng đợi', icon: 'list' as const },
  ];
  async function logout() {
    try {
      await api('/api/auth/logout', {});
      session.reload();
      router.push('/admin/login');
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }
  return (
    <>
      <div className="admin-top">
        <span className="eyebrow">PRODUCTION STUDIO</span>
        <div>
          <span>{session.data.user.email}</span>
          <button className="text-button" onClick={() => void logout()}>
            Đăng xuất
          </button>
        </div>
      </div>
      <nav className="admin-nav" aria-label="Điều hướng Studio">
        {links.map((link) => (
          <Link key={link.href} href={link.href} className={pathname === link.href ? 'active' : ''}>
            <Icon name={link.icon} size={17} />
            {link.label}
          </Link>
        ))}
      </nav>
      {error && <Notice>{error}</Notice>}
      {children}
    </>
  );
}

export function LoginForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      await api('/api/auth/login', { email: form.get('email'), password: form.get('password') });
      router.push('/admin');
      router.refresh();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="login-page">
      <div className="login-intro">
        <span className="eyebrow">TỪ CON CHỮ ĐẾN GIỌNG KỂ</span>
        <h1>
          Câu chuyện bắt đầu
          <br />
          từ <em>bạn.</em>
        </h1>
        <p>
          Không gian sản xuất audio của Ghiền Audio.
          <br />
          Dịch. Biên tập. Tạo giọng đọc. Phát hành.
        </p>
        <div className="production-steps">
          <span>01 / Nội dung</span>
          <span>02 / Giọng kể</span>
          <span>03 / Người nghe</span>
        </div>
      </div>
      <form className="panel login-form" onSubmit={(event) => void submit(event)}>
        <Icon name="settings" size={27} />
        <h2>Đăng nhập Studio</h2>
        <p>Dành cho quản trị viên và biên tập viên.</p>
        <label>
          Email
          <input
            name="email"
            type="email"
            autoComplete="username"
            required
            placeholder="Email quản trị viên"
          />
        </label>
        <label>
          Mật khẩu
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            placeholder="Nhập mật khẩu"
          />
        </label>
        {error && <Notice>{error}</Notice>}
        <button className="button button-primary" disabled={busy} type="submit">
          {busy ? 'Đang đăng nhập…' : 'Mở không gian sáng tạo'}
          <Icon name="arrow" size={17} />
        </button>
        <Link href="/" className="back-link">
          ← Trở về không gian nghe
        </Link>
      </form>
    </div>
  );
}
