import { describe, it, expect } from 'vitest';
import { chapterGroups, selectChapters } from '../../features/novels/domain/chapter-groups';
import type { Chapter } from '../../features/novels/types';
const chapter = (number: number): Chapter => ({ id: String(number), novelId: 'story', number, title: 'Chương ' + number, status: 'UPCOMING', durationSeconds: 0, audioUrl: null });
describe('chapter navigation', () => {
  it('divides a thousand chapters into ten non-overlapping ranges', () => {
    const chapters = Array.from({ length: 1000 }, (_, i) => chapter(i + 1));
    const groups = chapterGroups(chapters);
    expect(groups).toHaveLength(10);
    expect(groups[0]).toEqual({ start: 1, end: 100 });
    expect(groups[9]).toEqual({ start: 901, end: 1000 });
    expect(groups.flatMap(group => selectChapters(chapters, group, '', false))).toEqual(chapters);
  });
  it('preserves trial chapter zero, sparse numbers and partial final ranges', () => {
    expect(chapterGroups([chapter(212), chapter(0), chapter(1), chapter(101), chapter(100)])).toEqual([{ start: 0, end: 0 }, { start: 1, end: 100 }, { start: 101, end: 101 }, { start: 201, end: 212 }]);
    expect(chapterGroups([])).toEqual([]);
  });
  it('sorts within a range without mutating input and searches across ranges', () => {
    const chapters = [chapter(1), chapter(100), chapter(1000)];
    expect(selectChapters(chapters, { start: 1, end: 100 }, ' ', true).map(c => c.number)).toEqual([100, 1]);
    expect(selectChapters(chapters, { start: 1, end: 100 }, 'chuong 1000', false)).toEqual([chapters[2]]);
    expect(selectChapters(chapters, { start: 1, end: 100 }, '  CHUONG   1000  ', false)).toEqual([chapters[2]]);
    expect(chapters.map(c => c.number)).toEqual([1, 100, 1000]);
    expect(selectChapters(chapters, undefined, 'missing', false)).toEqual([]);
  });
});
