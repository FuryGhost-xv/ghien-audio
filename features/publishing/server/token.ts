import { env } from 'cloudflare:workers';

export function publisherToken(): string { return String((env as Cloudflare.Env & { PUBLISH_TOKEN?: string }).PUBLISH_TOKEN || ''); }

