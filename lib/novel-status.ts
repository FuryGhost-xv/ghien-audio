import type { Novel } from '../components/api';

// Release labels apply only until the story has published audio chapters.
export function hasNovelAudio(novel: Pick<Novel, 'chapterCount'>): boolean {
  return novel.chapterCount > 0;
}
export function audioReleaseStatus(novel: Pick<Novel, 'audioReleaseStatus' | 'isPreview'>): 'UPCOMING' | 'UPDATING' {
  return novel.audioReleaseStatus ?? (novel.isPreview ? 'UPCOMING' : 'UPDATING');
}
export function novelStatusLabel(novel: Pick<Novel, 'chapterCount' | 'audioReleaseStatus' | 'isPreview' | 'status'>): string {
  if (!hasNovelAudio(novel)) return audioReleaseStatus(novel) === 'UPCOMING' ? 'Sắp ra mắt' : 'Đang cập nhật';
  return ({ COMPLETED: 'Trọn bộ', ONGOING: 'Đang ra', PAUSED: 'Tạm dừng' } as Record<string, string>)[novel.status] || novel.status;
}
