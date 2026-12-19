import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Điều khoản sử dụng' };

export default function TermsPage() {
  return <article className="information-page">
    <header>
      <p className="eyebrow">GHIỀN AUDIO</p>
      <h1>Điều khoản sử dụng</h1>
      <p>Các nguyên tắc khi dùng website, trao đổi với người nghe và gửi nội dung lên Ghiền Audio.</p>
    </header>
    <section>
      <h2>Bảo vệ tài khoản</h2>
      <p>Giữ kín mật khẩu và liên kết khôi phục tài khoản. Không dùng tài khoản của người khác khi chưa được phép và đăng xuất sau khi sử dụng thiết bị dùng chung.</p>
    </section>
    <section>
      <h2>Sử dụng nội dung đúng quyền</h2>
      <p>Chỉ gửi văn bản, hình ảnh hoặc audio mà bạn có quyền sử dụng. Không đăng lại hoặc phân phối nội dung khi chưa có quyền phù hợp.</p>
      <p>Việc tạo hoặc tải audio không tự cấp quyền đối với văn bản gốc hay giọng đọc. Khi dùng công cụ AI, bạn cần tuân thủ điều kiện của dịch vụ đã chọn.</p>
    </section>
    <section>
      <h2>Tôn trọng người dùng và hệ thống</h2>
      <ul>
        <li>Không spam, quấy rối, mạo danh hoặc công khai thông tin riêng tư của người khác.</li>
        <li>Không gửi báo lỗi sai sự thật hoặc lặp lại để gây cản trở việc xử lý.</li>
        <li>Không tìm cách truy cập trái phép, phá hoại hoặc lạm dụng tài nguyên của website.</li>
      </ul>
    </section>
    <section>
      <h2>Phản ánh nội dung và sự cố</h2>
      <p>Dùng <Link prefetch={false} href="/support#bao-loi-chuong">Báo lỗi chương</Link> khi gặp vấn đề với audio. Với phản ánh về nội dung hoặc quyền sử dụng, xem <Link prefetch={false} href="/contact">Thông tin liên hệ</Link> và cung cấp đường dẫn cùng mô tả liên quan.</p>
      <p>Cách website sử dụng thông tin được trình bày trong <Link prefetch={false} href="/privacy">Chính sách bảo mật</Link>.</p>
    </section>
  </article>;
}
