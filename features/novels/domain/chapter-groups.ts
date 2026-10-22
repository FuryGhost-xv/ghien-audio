import type { Chapter } from '../types';

export type ChapterGroup = { start: number; end: number };

/** Stable chapter-number ranges, including a separate chapter-zero preview. */
export function chapterGroups(chapters: Pick<Chapter, 'number'>[]): ChapterGroup[] {
  const ranges = new Map<number, number>();
  for (const { number } of chapters) {
    const start = number === 0 ? 0 : Math.floor((number - 1) / 100) * 100 + 1;
    ranges.set(start, Math.max(ranges.get(start) ?? number, number));
  }
  return Array.from(ranges, ([start, end]) => ({ start, end })).sort((a, b) => a.start - b.start);
}

const normalize = (value: string) => value.trim().toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

export function selectChapters(chapters: Chapter[], group: ChapterGroup | undefined, query: string, descending: boolean): Chapter[] {
  const term = normalize(query);
  return chapters.filter(chapter => term
    ? normalize(`${chapter.number} ${chapter.title}`).includes(term)
    : !group || (chapter.number >= group.start && chapter.number <= group.end))
    .sort((a, b) => descending ? b.number - a.number : a.number - b.number);
}
