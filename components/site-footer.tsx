import Link from 'next/link';
import { BrandMark } from './icons';
import { ContactLinks } from '../features/contact/components/contact-links';

export function SiteFooter() {
  return <footer className="site-footer" aria-label="Thông tin Ghiền Audio">
    <div className="footer-intro">
      <Link prefetch={false} href="/" className="brand footer-brand" aria-label="Ghiền Audio — Trang chủ">
        <BrandMark />
        <span>ghiền<span className="brand-secondary">audio</span><span className="brand-dot">.</span></span>
      </Link>
      <p>Một câu chuyện hay.<br />Một trải nghiệm nghe trọn vẹn.</p>
    </div>
    <nav className="footer-group" aria-label="Hỗ trợ người dùng">
      <h2>Hỗ trợ người dùng</h2>
      <Link prefetch={false} href="/support">Hướng dẫn sử dụng</Link>
      <Link prefetch={false} href="/support#bao-loi-chuong">Báo lỗi chương</Link>
      <Link prefetch={false} href="/forgot-password">Quên mật khẩu</Link>
    </nav>
    <nav className="footer-group" aria-label="Chính sách và điều khoản">
      <h2>Thông tin</h2>
      <Link prefetch={false} href="/privacy">Chính sách bảo mật</Link>
      <Link prefetch={false} href="/terms">Điều khoản sử dụng</Link>
      <Link prefetch={false} href="/contact">Thông tin liên hệ</Link>
    </nav>
    <div className="footer-group footer-contact">
      <h2>Kết nối với Ghiền Audio</h2>
      <p>Góp ý về website và nội dung truyện.</p>
      <ContactLinks />
    </div>
  </footer>;
}
