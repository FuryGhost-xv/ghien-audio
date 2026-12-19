import type { Novel } from '../../novels/types';
import { hasNovelAudio, audioReleaseStatus } from '../../novels/domain/novel-status';

export const filterStatuses = {
  ONGOING: 'Đang cập nhật', COMPLETED: 'Trọn bộ', UPCOMING: 'Sắp ra mắt',
} as const;
export type CatalogFilters = { query: string; genres: string[]; statuses: string[]; sort: string };
export const emptyFilters: CatalogFilters = { query: '', genres: [], statuses: [], sort: 'relevance' };

export function normalizeSearch(value: string): string {
  return value.trim().toLocaleLowerCase('vi').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ');
}

const filterStatus = (value: string) => value === 'UPDATING' ? 'ONGOING' : value;

export function parseCatalogFilters(params: URLSearchParams): CatalogFilters {
  const sort = params.get('sort') || 'relevance';
  return {
    query: (params.get('q') || '').trim().slice(0, 300),
    genres: [...new Set(params.getAll('genre').map(value => value.trim()).filter(Boolean))],
    statuses: [...new Set(params.getAll('status').map(filterStatus)
      .filter(value => Object.hasOwn(filterStatuses, value)))],
    sort: ['relevance', 'recent', 'popular', 'title'].includes(sort) ? sort : 'relevance',
  };
}

export function catalogFilterParams(filters: CatalogFilters): URLSearchParams {
  const params = new URLSearchParams();
  const query = filters.query.trim().slice(0, 300);
  if (query) params.set('q', query);
  filters.genres.forEach(value => params.append('genre', value));
  filters.statuses.forEach(value => params.append('status', value));
  if (filters.sort !== 'relevance') params.set('sort', filters.sort);
  return params;
}

function titleMatchScore(novel: Novel, term: string): number {
  if (!term) return 0;
  const title = normalizeSearch(novel.title);
  const alternative = normalizeSearch(novel.alternativeTitle || '');
  if (title === term) return 6;
  if (alternative === term) return 5;
  if (title.startsWith(term)) return 4;
  if (title.includes(term)) return 3;
  if (alternative.includes(term)) return 2;
  return normalizeSearch([novel.author, ...novel.genres, ...novel.tags].join(' ')).includes(term) ? 1 : 0;
}

export function filterCatalog(novels: Novel[], filters: CatalogFilters): Novel[] {
  const term = normalizeSearch(filters.query);
  const genres = filters.genres.map(normalizeSearch);
  const statuses = filters.statuses.map(filterStatus);

  return novels.map(novel => ({ novel, score: titleMatchScore(novel, term) }))
    .filter(({ novel, score }) => {
      if (term && score === 0) return false;
      if (!genres.every(genre => novel.genres.some(value => normalizeSearch(value) === genre))) return false;
      const status = hasNovelAudio(novel) ? novel.status : audioReleaseStatus(novel);
      return !statuses.length || statuses.includes(filterStatus(status));
    })
    .sort((a, b) => {
      if (a.score !== b.score) return b.score - a.score;
      if (filters.sort === 'title') {
        return a.novel.title.localeCompare(b.novel.title, 'vi') || a.novel.id.localeCompare(b.novel.id);
      }
      if (filters.sort === 'popular' && a.novel.listeningCount !== b.novel.listeningCount) {
        return b.novel.listeningCount - a.novel.listeningCount;
      }
      return (b.novel.updatedAt || '').localeCompare(a.novel.updatedAt || '')
        || a.novel.title.localeCompare(b.novel.title, 'vi') || a.novel.id.localeCompare(b.novel.id);
    })
    .map(item => item.novel);
}
