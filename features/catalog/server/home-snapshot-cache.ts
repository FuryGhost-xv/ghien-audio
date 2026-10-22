import hosting from '../../../.openai/hosting.json';
import type { HomeData } from '../types';

// This contains only published catalog/ranking data, never HTML, sessions or user data.
// Five seconds caps staleness across PoPs; successful writes purge the current PoP.
const key = new Request(`https://ghien-audio-moi.fuzzygrape17.chatgpt.site/_internal/public-home-v1/${hosting.project_id}`);
let generation = 0;
function edgeCache(): Cache | undefined {
  return (globalThis.caches as CacheStorage & { default?: Cache } | undefined)?.default;
}
export async function cachedHomeSnapshot(load: () => Promise<HomeData>): Promise<HomeData> {
  const cache = edgeCache();
  if (!cache) return { ...await load(), cacheStatus: 'BYPASS' };
  try {
    const saved = await cache.match(key);
    if (saved) return { ...await saved.json() as HomeData, cacheStatus: 'HIT' };
  } catch { /* Cache failures cannot block the actual public data source. */ }
  const version = generation;
  const data = await load();
  if (version === generation) {
    try {
      await cache.put(key, Response.json(data, { headers: { 'Cache-Control': 'public,max-age=5' } }));
    } catch { /* Unsupported/cache-unavailable environments use the fresh data. */ }
  }
  return { ...data, cacheStatus: 'MISS' };
}
export async function invalidateHomeSnapshot() {
  generation++;
  try { await edgeCache()?.delete(key); } catch { /* Five-second TTL still bounds stale copies. */ }
}
