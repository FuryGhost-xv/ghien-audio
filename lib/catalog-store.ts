import { env } from 'cloudflare:workers';
import {validGatewayUrl} from './reset-mail';
export function catalogStore() {
  if (!env.DB || !env.BUCKET) throw new Error('Catalog storage is unavailable');
  return { db: env.DB, audio: env.BUCKET };
}
export function publisherToken(): string { return String((env as Cloudflare.Env & { PUBLISH_TOKEN?: string }).PUBLISH_TOKEN || ''); }

// Secrets remain server-side and are configured through Sites environment settings.
export function mailConfiguration():import('./reset-mail').MailConfiguration|null{
 const settings=env as Cloudflare.Env & {MAIL_PROVIDER?:string;MAIL_GATEWAY_URL?:string;MAIL_GATEWAY_SECRET?:string;SMTP2GO_API_KEY?:string;MAIL_FROM?:string;PUBLIC_SITE_URL?:string};
 const origin=settings.PUBLIC_SITE_URL?.trim();if(!origin)return null;
 try{
  const url=new URL(origin);if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)return null;
  if(settings.MAIL_PROVIDER==='apps-script'){
   const gatewayUrl=settings.MAIL_GATEWAY_URL?.trim(),gatewaySecret=settings.MAIL_GATEWAY_SECRET?.trim();
   return gatewayUrl&&gatewaySecret&&validGatewayUrl(gatewayUrl)&&/^[a-f0-9]{64}$/.test(gatewaySecret)?{provider:'apps-script',gatewayUrl,gatewaySecret,siteOrigin:url.origin}:null;
  }
  if(settings.MAIL_PROVIDER&&settings.MAIL_PROVIDER!=='smtp2go')return null;
  const apiKey=settings.SMTP2GO_API_KEY?.trim(),sender=settings.MAIL_FROM?.trim();
  return apiKey&&sender&&/^api-[a-zA-Z0-9]{32}$/.test(apiKey)&&/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(sender)?{provider:'smtp2go',apiKey,sender,siteOrigin:url.origin}:null;
 }catch{return null;}
}
