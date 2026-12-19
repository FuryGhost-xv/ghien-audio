import type { Metadata } from 'next';
import Link from 'next/link';
import { ContactLinks } from '../../features/contact/components/contact-links';

export const metadata: Metadata = { title: 'Liên hệ' };

export default function ContactPage() {
  return <article className="information-page">
    <header>
      <p className="eyebrow">GHIỀN AUDIO</p>
      <h1>Liên hệ</h1>
      <p>Góp ý về website, phản ánh nội dung hoặc tìm cách xử lý một vấn đề.</p>
    </header>
    <section>
      <h2>Thông tin liên hệ</h2>
      <ContactLinks />
      <p>Nếu gặp lỗi trong một chương truyện, bạn có thể dùng chức năng <Link prefetch={false} href="/support#bao-loi-chuong">Báo lỗi chương</Link> để gửi phản ánh cho quản trị viên.</p>
    </section>
    <section>
      <h2>Thông tin giúp xử lý nhanh hơn</h2>
      <ul>
        <li>Đường dẫn trang, tên truyện và số chương liên quan.</li>
        <li>Mô tả vấn đề và thời điểm xảy ra.</li>
        <li>Thiết bị, trình duyệt đang dùng và ảnh thông báo lỗi nếu có.</li>
      </ul>
      <p>Không gửi mật khẩu, mã đăng nhập hoặc khóa API trong nội dung phản ánh.</p>
    </section>
    <p>Bạn cũng có thể xem <Link prefetch={false} href="/support">Hỗ trợ người dùng</Link> để tìm hướng dẫn cho các thao tác thường gặp.</p>
  </article>;
}
