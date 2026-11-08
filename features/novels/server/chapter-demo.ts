import type { Novel, NovelDetail } from '../types';

const demoId = '8f034d17-114d-48bd-a9fd-1bcaf0000150';
const chapterCount = 150;

export const chapterDemoNovel = {
  id: demoId,
  displayOnly: true,
  title: 'Thư Viện Sau Nửa Đêm',
  author: 'Ghiền Audio',
  sourceLanguage: 'vi',
  coverUrl: '/covers/samples/thu-vien-sau-nua-dem.webp',
  description: 'Mỗi đêm, một cuốn sách vô danh xuất hiện trên bục đọc của thư viện cổ. Khi mở nó, người thủ thư trẻ tìm thấy những ký ức đã biến mất khỏi cả thành phố.',
  genres: [],
  tags: [],
  status: 'ONGOING',
  audioReleaseStatus: 'UPCOMING',
  chapterCount,
  audioChapterCount: 0,
  totalDurationSeconds: 0,
  listeningCount: 0,
  followers: 0,
  updatedAt: '2026-11-08T08:12:45.655Z',
} satisfies Novel;

export function readChapterDemo(novelId: string): NovelDetail | undefined {
  if (novelId !== demoId) return;

  return {
    displayOnly: chapterDemoNovel.displayOnly,
    novel: chapterDemoNovel,
    chapters: Array.from({ length: chapterCount }, (_, index) => {
      const number = index + 1;
      return {
        id: '8f034d17-114d-48bd-a9fd-' + String(number).padStart(12, '0'),
        novelId: demoId,
        number,
        title: 'Chương ' + number,
        status: 'UPCOMING',
        durationSeconds: 0,
        audioUrl: null,
        publishedAt: null,
      };
    }),
  };
}
