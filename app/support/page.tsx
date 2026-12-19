import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Hỗ trợ người dùng' };

export default function SupportPage() {
  return <article className="information-page">
    <header>
      <p className="eyebrow">GHIỀN AUDIO</p>
      <h1>Hỗ trợ người dùng</h1>
      <p>Hướng dẫn tìm truyện, nghe audio và xử lý các vấn đề thường gặp.</p>
    </header>
    <section>
      <h2>Tìm truyện và bắt đầu nghe</h2>
      <p>Mở <Link prefetch={false} href="/search">Tìm kiếm</Link>, nhập tên truyện hoặc chọn thể loại và trạng thái, rồi bấm Lọc. Mở truyện và chọn chương có audio để nghe.</p>
      <p>Truyện hoặc chương đang chờ audio có thể chưa phát được. Bạn có thể đăng nhập để theo dõi truyện yêu thích.</p>
    </section>
    <section id="bao-loi-chuong">
      <h2>Báo lỗi chương</h2>
      <p>Đăng nhập và chọn chương gặp vấn đề. Bấm biểu tượng lá cờ trên thanh phát, chọn loại lỗi và mô tả đoạn bị mất tiếng, sai nội dung hoặc không phát được.</p>
      <p>Kiểm tra kết nối và âm lượng thiết bị trước khi gửi. Nếu một chương đã có phản ánh tương tự, bạn không cần gửi lặp lại.</p>
    </section>
    <section>
      <h2>Quên mật khẩu</h2>
      <p>Mở trang <Link prefetch={false} href="/forgot-password">Khôi phục mật khẩu</Link> và nhập email đã đăng ký. Kiểm tra cả thư mục spam nếu chưa thấy email, sau đó mở liên kết để đặt mật khẩu mới.</p>
    </section>
    <section>
      <h2>Trang không tải hoặc mất tiến độ nghe</h2>
      <p>Nếu trang báo chưa tải được, thử tải lại và kiểm tra kết nối. Khi lỗi tiếp diễn, ghi lại đường dẫn, thời điểm và thông báo lỗi để <Link prefetch={false} href="/contact">liên hệ hỗ trợ</Link>.</p>
      <p>Vị trí nghe dở được lưu trên trình duyệt của thiết bị hiện tại. Đổi máy hoặc xóa dữ liệu trình duyệt có thể làm mất tiến độ này.</p>
      <p>Nếu dùng công cụ tạo audio của quản trị viên, hãy làm việc trong một tab và tải file cần giữ về máy. Đóng tab sẽ dừng quá trình đang chạy.</p>
    </section>
  </article>;
}
