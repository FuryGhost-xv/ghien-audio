import { env } from 'cloudflare:workers';
export function catalogStore() {
  if (!env.DB || !env.BUCKET) throw new Error('Catalog storage is unavailable');
  return { db: env.DB, audio: env.BUCKET };
}
export function publisherToken(): string { return String((env as Cloudflare.Env & { PUBLISH_TOKEN?: string }).PUBLISH_TOKEN || ''); }
