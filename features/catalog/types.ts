import type { Novel } from '../novels/types';
export type CatalogData = { novels: Novel[]; homeRecent?: { mode: string; ids: string[] } };
export type CatalogPage = { novels: Novel[]; page: number; pages: number; total: number; pageSize: number; offset: number };
export type RankingData = { period: string; days: number; items: { novel: Novel; listens: number; listeners: number }[] };
export type HomeData = { cacheStatus?: 'HIT' | 'MISS' | 'BYPASS'; catalog: CatalogData; all: CatalogPage; rankings: RankingData };
