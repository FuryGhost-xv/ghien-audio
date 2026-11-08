import type { NovelDetail } from '../types';

const demoId = '8f034d17-114d-48bd-a9fd-1bcaf0000150';
const chapterCount = 150;

export function readChapterDemo(novelId: string): NovelDetail | undefined {
  if (novelId !== demoId) return;

  return {
    displayOnly: true,
    novel: {
      id: demoId,
      title: 'Truyện kiểm thử 150 chương',
      author: 'Ghiền Audio',
      sourceLanguage: 'vi',
      description: 'Truyện mẫu để kiểm tra danh sách và nhóm chương. Các chương chưa có audio.',
      genres: [],
      tags: [],
      status: 'ONGOING',
      audioReleaseStatus: 'UPCOMING',
      chapterCount,
      audioChapterCount: 0,
      totalDurationSeconds: 0,
      listeningCount: 0,
      followers: 0,
    },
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
