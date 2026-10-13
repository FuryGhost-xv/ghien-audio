import {createHmac,randomUUID} from 'node:crypto';
export type MailConfiguration={siteOrigin:string} & ({provider:'apps-script';gatewayUrl:string;gatewaySecret:string}|{provider?:'smtp2go';apiKey:string;sender:string});
export function validGatewayUrl(value:string){try{const url=new URL(value);return url.protocol==='https:'&&url.hostname==='script.google.com'&&!url.username&&!url.password&&!url.port&&!url.search&&!url.hash&&/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url.pathname);}catch{return false;}}
export async function sendPasswordResetEmail(config:MailConfiguration,address:string,link:string,send:typeof fetch=fetch){
 if(config.provider==='apps-script')return sendViaAppsScript(config,address,link,send);
 const text=`Bạn vừa yêu cầu đặt lại mật khẩu Ghiền Audio.

Mở link sau để tạo mật khẩu mới:
${link}

Link có hiệu lực trong 30 phút và chỉ dùng được một lần.
Nếu không phải bạn yêu cầu, hãy bỏ qua email này. Mật khẩu hiện tại của bạn vẫn được giữ nguyên.`;
 const response=await send('https://api.smtp2go.com/v3/email/send',{
  method:'POST',headers:{'Content-Type':'application/json','X-Smtp2go-Api-Key':config.apiKey},
  body:JSON.stringify({sender:`Ghiền Audio <${config.sender}>`,to:[address],subject:'Đặt lại mật khẩu Ghiền Audio',text_body:text}),
  signal:AbortSignal.timeout(10000),redirect:'manual',
 });
 const result=await response.json().catch(()=>null) as {data?:{succeeded?:number;failed?:number}}|null;
 // HTTP 200 alone is insufficient: the provider also reports per-recipient failure.
 if(!response.ok||result?.data?.succeeded!==1||result.data.failed!==0)throw new Error('Password reset email delivery failed');
}

async function sendViaAppsScript(config:Extract<MailConfiguration,{provider:'apps-script'}>,email:string,link:string,send:typeof fetch){
 if(!validGatewayUrl(config.gatewayUrl)||!/^[a-f0-9]{64}$/.test(config.gatewaySecret))throw new Error('Invalid mail gateway configuration');
 const timestamp=Math.floor(Date.now()/1000),nonce=randomUUID();
 const signature=createHmac('sha256',config.gatewaySecret).update(JSON.stringify([timestamp,nonce,email,link])).digest('hex');
 const signal=AbortSignal.timeout(18000);
 let response=await send(config.gatewayUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({timestamp,nonce,email,link,signature}),signal,redirect:'manual'});
 // ContentService returns a redirect to Google's result host. Never forward a
 // signed request or an authentication header to an arbitrary redirect target.
 if(response.status===302||response.status===303){
  const location=response.headers.get('location');
  if(!location)throw new Error('Mail gateway response invalid');
  const target=new URL(location);
  if(target.protocol!=='https:'||target.hostname!=='script.googleusercontent.com'||target.username||target.password||target.port)throw new Error('Mail gateway response invalid');
  // Workerd supports manual/follow here; reject a further redirect via !ok below.
  response=await send(target.toString(),{method:'GET',signal,redirect:'manual'});
 }
 const result=await response.json().catch(()=>null) as {ok?:boolean}|null;
 if(!response.ok||result?.ok!==true)throw new Error('Password reset email delivery failed');
}
