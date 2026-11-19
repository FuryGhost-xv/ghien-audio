import { cachedHomeSnapshot } from './home-snapshot-cache';
import { homeSchema, readHome } from './home-config';
import { CATALOG_PAGE_SIZE, catalogPage } from '../domain/catalog-pagination';
import { novel } from '../../novels/server/serialization';
import { chapterDemoNovel } from '../../novels/server/chapter-demo';
import type { CatalogData, HomeData } from '../types';

import {filterCatalog,emptyFilters} from '../domain/catalog-filters';

const demoData = JSON.stringify(chapterDemoNovel);

// Share one public list across search, homepage rendering and pagination.
function publicNovels(db: D1Database, select: string, ...parameters: number[]) {
  return db.prepare(`WITH public_novels AS (
    SELECT id, data, rowid AS catalog_order, 0 AS is_demo FROM novels WHERE visible=1 AND id<>?
    UNION ALL
    SELECT ?, ?, 0, 1
  ) ${select}`).bind(chapterDemoNovel.id, chapterDemoNovel.id, demoData, ...parameters);
}

function publicNovelCount(db: D1Database) {
  return publicNovels(db, 'SELECT COUNT(*) AS total FROM public_novels');
}

function publicNovelPage(db: D1Database, limit: number, offset: number) {
  return publicNovels(db,
    "SELECT data FROM public_novels ORDER BY is_demo DESC, json_extract(data,'$.updatedAt') DESC, id ASC LIMIT ? OFFSET ?",
    limit, offset);
}

export function rankingStatement(db: D1Database, since: string) {
  return db.prepare("SELECT n.data,COUNT(DISTINCT p.listener) AS listeners FROM novels n LEFT JOIN chapters c ON c.novel_id=n.id AND json_extract(c.data,'$.status')='PUBLISHED' LEFT JOIN listening_completions p ON p.chapter_id=c.id AND p.completed_at>=? WHERE n.visible=1 GROUP BY n.id ORDER BY listeners DESC,json_extract(n.data,'$.updatedAt') DESC,n.id ASC LIMIT 7").bind(since);
}

export async function readCatalogPage(db: D1Database, requested: number) {
  const count = await publicNovelCount(db).first<{ total: number }>();
  const paging = catalogPage(count?.total ?? 0, requested);
  const rows = await publicNovelPage(db, paging.pageSize, paging.offset).all<{ data: string }>();
  return { ...paging, novels: rows.results.map(novel) };
}

export function searchCatalog(catalog:CatalogData,query=''):CatalogData {
 return {...catalog,novels:filterCatalog(catalog.novels,{...emptyFilters,query})};
}
export async function readCatalog(db: D1Database, audio: R2Bucket, query = ''): Promise<CatalogData> {
  const [rows, home] = await Promise.all([
    publicNovels(db, 'SELECT data FROM public_novels ORDER BY is_demo DESC, catalog_order DESC').all<{ data: string }>(),
    readHome(db, audio),
  ]);
  return searchCatalog({ homeRecent: home.config, novels: rows.results.map(novel) }, query);
}

/** One D1 round trip for all public homepage sections; no account/session data. */
export function readHomePage(db: D1Database, audio: R2Bucket): Promise<HomeData> {
  return cachedHomeSnapshot(() => readFreshHomePage(db, audio));
}
async function readFreshHomePage(db: D1Database, audio: R2Bucket): Promise<HomeData> {
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const result = await db.batch([
    publicNovels(db, 'SELECT data FROM public_novels ORDER BY is_demo DESC, catalog_order DESC LIMIT 200'),
    publicNovelCount(db),
    publicNovelPage(db, CATALOG_PAGE_SIZE, 0),
    db.prepare("SELECT value FROM site_settings WHERE key='home_recent'"),
    rankingStatement(db, since),
  ]);
  const recent = result[3].results[0] as { value: string } | undefined;
  const config = recent ? homeSchema.parse(JSON.parse(recent.value)) : (await readHome(db, audio)).config;
  const total = Number((result[1].results[0] as { total: number }).total);
  return {
    catalog: { homeRecent: config, novels: (result[0].results as { data: string }[]).map(novel) },
    all: { ...catalogPage(total, 1), novels: (result[2].results as { data: string }[]).map(novel) },
    rankings: { period: 'month', days: 30, items: (result[4].results as { data: string; listeners: number }[]).map(row => ({ novel: novel(row), listeners: row.listeners })) },
  };
}
