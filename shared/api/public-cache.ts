// Only anonymous, public reading data may be shared between browser components.
const ttl = 10000;
const values = new Map<string, { data: unknown; expires: number }>();
const pending = new Map<string, Promise<unknown>>();
let generation = 0;
export function isPublicResource(path: string) {
  if (path === '/api/contact') return true;
  return /^\/api\/(catalog(?:\/all)?(?:\?|$)|rankings(?:\?|$)|novels\/[a-f0-9-]{36}(?:\?|$))/.test(path);
}
export function readPublicResource<T>(path: string): T | null {
  if (typeof window === 'undefined' || !isPublicResource(path)) return null;
  const entry = values.get(path);
  if (!entry || entry.expires <= Date.now()) { values.delete(path); return null; }
  return entry.data as T;
}
export function seedPublicResource(path: string, data: unknown) {
  if (typeof window !== 'undefined' && isPublicResource(path)) {
    if (values.size >= 32 && !values.has(path)) values.delete(values.keys().next().value!);
    values.set(path, { data, expires: Date.now() + ttl });
  }
}
export function invalidatePublicResources(path?: string) {
  if (path && !isPublicResource(path)) return;
  generation++;
  if (path) { values.delete(path); pending.delete(path); } else { values.clear(); pending.clear(); }
}
export async function loadPublicResource<T>(path: string, load: () => Promise<T>): Promise<T> {
  if (typeof window === 'undefined' || !isPublicResource(path)) return load();
  const cached = readPublicResource<T>(path);
  if (cached !== null) return cached;
  const active = pending.get(path);
  if (active) return active as Promise<T>;
  const version = generation;
  const promise = load().then(data => { if (version === generation) seedPublicResource(path, data); return data; }).finally(() => { if (pending.get(path) === promise) pending.delete(path); });
  pending.set(path, promise);
  return promise;
}
