export type MailConfiguration={apiKey:string;sender:string;siteOrigin:string};
export async function sendPasswordResetEmail(config:MailConfiguration,address:string,link:string,send:typeof fetch=fetch){
 const text=`Bạn vừa yêu cầu đặt lại mật khẩu Ghiền Audio.

Mở link sau để tạo mật khẩu mới:
${link}

Link có hiệu lực trong 30 phút và chỉ dùng được một lần.
Nếu không phải bạn yêu cầu, hãy bỏ qua email này. Mật khẩu hiện tại của bạn vẫn được giữ nguyên.`;
 const response=await send('https://api.smtp2go.com/v3/email/send',{
  method:'POST',headers:{'Content-Type':'application/json','X-Smtp2go-Api-Key':config.apiKey},
  body:JSON.stringify({sender:`Ghiền Audio <${config.sender}>`,to:[address],subject:'Đặt lại mật khẩu Ghiền Audio',text_body:text}),
  signal:AbortSignal.timeout(10000),redirect:'error',
 });
 const result=await response.json().catch(()=>null) as {data?:{succeeded?:number;failed?:number}}|null;
 // HTTP 200 alone is insufficient: the provider also reports per-recipient failure.
 if(!response.ok||result?.data?.succeeded!==1||result.data.failed!==0)throw new Error('Password reset email delivery failed');
}
