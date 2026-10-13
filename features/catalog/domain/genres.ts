export const genreGroups = [
  { title: 'Kỳ ảo & võ hiệp', items: ['Tiên hiệp', 'Tu tiên', 'Kiếm hiệp', 'Huyền huyễn', 'Fantasy', 'Dị giới', 'Dị năng'] },
  { title: 'Tình cảm & nhân vật', items: ['Ngôn tình', 'Đam mỹ', 'Bách hợp', 'Sủng', 'Ngược', 'Nữ cường', 'Nữ phụ'] },
  { title: 'Thời đại & bối cảnh', items: ['Cổ đại', 'Lịch sử', 'Cận đại', 'Hiện đại', 'Đô thị', 'Đông phương', 'Phương Tây'] },
  { title: 'Xuyên chuyển & hệ thống', items: ['Xuyên không', 'Xuyên sách', 'Xuyên nhanh', 'Trọng sinh', 'Hệ thống', 'Mạt thế', 'Tương lai'] },
  { title: 'Khám phá & bí ẩn', items: ['Phiêu lưu', 'Hành động', 'Trinh thám', 'Bí ẩn', 'Kinh dị', 'Linh dị', 'Thám hiểm'] },
  { title: 'Đời sống & đấu trí', items: ['Thanh xuân', 'Hài hước', 'Điền văn', 'Cung đấu', 'Gia đấu', 'Quan trường', 'Giải trí'] },
  { title: 'Chiến đấu & năng lực', items: ['Khoa huyễn', 'Võng du', 'Quân sự', 'Sinh tồn', 'Ngự thú sư', 'Pháp sư', 'Thiên phú'] },
  { title: 'Hình thức & sáng tác', items: ['Truyện ngắn', 'Đoản văn', 'Light Novel', 'Fanfic', 'Truyện teen', 'Việt Nam', 'Truyện sáng tác'] },
];

export const standardGenres = genreGroups.flatMap(group => group.items);
