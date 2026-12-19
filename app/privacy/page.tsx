import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Chính sách bảo mật' };

export default function PrivacyPage() {
  return <article className="information-page">
    <header>
      <p className="eyebrow">GHIỀN AUDIO</p>
      <h1>Chính sách bảo mật</h1>
      <p>Thông tin về dữ liệu được sử dụng để vận hành tài khoản và các chức năng của Ghiền Audio.</p>
    </header>
    <section>
      <h2>Tài khoản và hồ sơ</h2>
      <p>Khi đăng ký, website lưu email, tên hiển thị và mật khẩu dưới dạng đã băm. Bạn có thể bổ sung ảnh đại diện, ảnh bìa và phần giới thiệu trong hồ sơ.</p>
      <p>Những thông tin này phục vụ đăng nhập, khôi phục mật khẩu và hiển thị hồ sơ theo các chức năng của website.</p>
    </section>
    <section>
      <h2>Hoạt động nghe và dữ liệu trên thiết bị</h2>
      <p>Truyện theo dõi, thư viện, bộ sưu tập và lượt phát đủ điều kiện (nghe đủ 2 phút nội dung hoặc nghe trọn chương) được lưu trên hệ thống để phục vụ các chức năng tương ứng.</p>
      <p>Website dùng cookie để duy trì đăng nhập và nhận diện người nghe. Lựa chọn giao diện và vị trí nghe dở được lưu trong trình duyệt. Xóa dữ liệu trình duyệt có thể khiến bạn đăng xuất và mất tiến độ cục bộ.</p>
    </section>
    <section>
      <h2>Bình luận và phản ánh</h2>
      <p>Bình luận hiển thị cùng tên, ảnh đại diện và nhãn thành viên của người viết. Nội dung báo lỗi chương được chuyển đến khu vực quản trị để xử lý.</p>
      <p>Khi quản trị viên hoặc cộng tác viên chỉnh sửa nội dung trong khu vực quản trị, hệ thống lưu tài khoản, thời điểm, nội dung thay đổi và địa chỉ IP nếu có. Chỉ quản trị viên được xem nhật ký này.</p>
      <p>Tránh đưa thông tin riêng tư vào bình luận công khai. Việc gỡ bình luận khỏi giao diện không đồng nghĩa nội dung đã được xóa vĩnh viễn khỏi hệ thống.</p>
    </section>
    <section>
      <h2>Các dịch vụ tham gia xử lý</h2>
      <p>Ghiền Audio sử dụng dịch vụ lưu trữ, gửi email khôi phục và các biện pháp chống lạm dụng để vận hành website. Những dịch vụ này xử lý dữ liệu cần thiết cho chức năng tương ứng.</p>
      <p>Với công cụ dịch và tạo audio dành cho quản trị viên, văn bản được gửi đến dịch vụ AI đã chọn. Bản làm việc và audio mới được lưu trong trình duyệt; người tạo cần tải MP3 để giữ thành file. Đăng file lên truyện là một thao tác riêng.</p>
    </section>
    <section>
      <h2>Quản lý thông tin của bạn</h2>
      <p>Bạn có thể chỉnh sửa các thông tin hồ sơ được hỗ trợ trong trang tài khoản và quản lý dữ liệu cục bộ qua cài đặt trình duyệt. Website hiện chưa có chức năng tự xóa tài khoản.</p>
      <p>Xem <Link prefetch={false} href="/contact">Thông tin liên hệ</Link> nếu cần phản ánh vấn đề liên quan đến dữ liệu cá nhân.</p>
    </section>
  </article>;
}
