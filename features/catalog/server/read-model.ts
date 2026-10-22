import { cachedHomeSnapshot } from './home-snapshot-cache';
import { homeSchema, readHome } from './home-config';
import { catalogPage } from '../domain/catalog-pagination';
import { novel } from '../../novels/server/serialization';
import type { CatalogData, HomeData } from '../types';

import {filterCatalog,emptyFilters} from '../domain/catalog-filters';
export function searchCatalog(catalog:CatalogData,query=''):CatalogData {
 return {...catalog,novels:filterCatalog(catalog.novels,{...emptyFilters,query})};
}
export async function readCatalog(db: D1Database, audio: R2Bucket, query = ''): Promise<CatalogData> {
  const [rows, home] = await Promise.all([
    db.prepare('SELECT data FROM novels WHERE visible=1 ORDER BY rowid DESC').all<{ data: string }>(),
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
    db.prepare('SELECT data FROM novels WHERE visible=1 ORDER BY rowid DESC LIMIT 200'),
    db.prepare('SELECT COUNT(*) AS total FROM novels WHERE visible=1'),
    db.prepare("SELECT data FROM novels WHERE visible=1 ORDER BY json_extract(data,'$.updatedAt') DESC, id ASC LIMIT 45"),
    db.prepare("SELECT value FROM site_settings WHERE key='home_recent'"),
    db.prepare("SELECT n.data,COUNT(DISTINCT p.listener) AS listeners FROM novels n LEFT JOIN chapters c ON c.novel_id=n.id AND json_extract(c.data,'$.status')='PUBLISHED' LEFT JOIN listening_completions p ON p.chapter_id=c.id AND p.completed_at>=? WHERE n.visible=1 GROUP BY n.id ORDER BY listeners DESC,json_extract(n.data,'$.updatedAt') DESC,n.id ASC LIMIT 7").bind(since),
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
