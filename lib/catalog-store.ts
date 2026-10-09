import { env } from 'cloudflare:workers';
export function catalogStore() {
  if (!env.DB || !env.BUCKET) throw new Error('Catalog storage is unavailable');
  return { db: env.DB, audio: env.BUCKET };
}
export function publisherToken(): string { return String((env as Cloudflare.Env & { PUBLISH_TOKEN?: string }).PUBLISH_TOKEN || ''); }

// Secrets remain server-side and are configured through Sites environment settings.
export function mailConfiguration():import('./reset-mail').MailConfiguration|null{
 const settings=env as Cloudflare.Env & {SMTP2GO_API_KEY?:string;MAIL_FROM?:string;PUBLIC_SITE_URL?:string};
 const apiKey=settings.SMTP2GO_API_KEY?.trim(),sender=settings.MAIL_FROM?.trim(),origin=settings.PUBLIC_SITE_URL?.trim();
 if(!apiKey||!sender||!origin||!/^api-[a-zA-Z0-9]{32}$/.test(apiKey)||!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(sender))return null;
 try{const url=new URL(origin);if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)return null;return {apiKey,sender,siteOrigin:url.origin};}catch{return null;}
}
