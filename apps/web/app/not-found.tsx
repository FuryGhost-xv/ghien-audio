import Link from 'next/link';
export default function NotFound() {
  return (
    <div className="empty-state">
      <span className="eyebrow">404 / LẠC MỘT NHỊP</span>
      <h1>Trang này chưa có trong câu chuyện.</h1>
      <p>Trở về và tìm một hành trình khác nhé.</p>
      <Link href="/" className="button button-primary">
        Về trang chủ
      </Link>
    </div>
  );
}
