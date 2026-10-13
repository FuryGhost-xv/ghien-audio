import { describe, expect, it, vi } from 'vitest';
import { catalogStore } from '../../db/storage';
import { mailConfiguration } from '../../features/accounts/server/mail-configuration';
import { publisherToken } from '../../features/publishing/server/token';
import { validGatewayUrl, sendPasswordResetEmail } from '../../features/accounts/server/reset-mail';
import { runtime } from '../support/runtime';

const smtp = {apiKey:'api-'+ 'x'.repeat(32),sender:'sender@example.invalid',siteOrigin:'https://example.invalid'};
const gateway = {provider:'apps-script' as const,gatewayUrl:'https://script.google.com/macros/s/qa_only/exec',gatewaySecret:'a'.repeat(64),siteOrigin:'https://example.invalid'};
describe('U-CONFIG: environment validation', () => {
  it('fails closed without storage and never invents a publisher token', () => {
    expect(() => catalogStore()).toThrow(); expect(publisherToken()).toBe('');
    runtime.env.DB = {}; runtime.env.BUCKET = {}; runtime.env.PUBLISH_TOKEN = 'qa-only';
    expect(catalogStore().db).toBe(runtime.env.DB); expect(publisherToken()).toBe('qa-only');
  });
  it.each(['http://example.invalid','https://user:pass@example.invalid','https://example.invalid/path','https://example.invalid/?q=1','https://example.invalid/#token','invalid'])('rejects unsafe site origin %s', origin => {
    Object.assign(runtime.env,{PUBLIC_SITE_URL:origin,SMTP2GO_API_KEY:smtp.apiKey,MAIL_FROM:smtp.sender}); expect(mailConfiguration()).toBeNull();
  });
  it('validates supported providers and server secrets', () => {
    expect(mailConfiguration()).toBeNull();
    Object.assign(runtime.env,{PUBLIC_SITE_URL:'https://example.invalid',SMTP2GO_API_KEY:smtp.apiKey,MAIL_FROM:smtp.sender});
    expect(mailConfiguration()).toEqual({...smtp,provider:'smtp2go'});
    runtime.env.MAIL_PROVIDER = 'unknown'; expect(mailConfiguration()).toBeNull();
    runtime.env.MAIL_PROVIDER = 'apps-script'; runtime.env.MAIL_GATEWAY_URL = gateway.gatewayUrl; runtime.env.MAIL_GATEWAY_SECRET = gateway.gatewaySecret;
    expect(mailConfiguration()).toEqual(gateway);
    runtime.env.MAIL_GATEWAY_SECRET = 'bad'; expect(mailConfiguration()).toBeNull();
    runtime.env.MAIL_PROVIDER = 'smtp2go'; runtime.env.MAIL_FROM = 'Name <sender@example.invalid>'; expect(mailConfiguration()).toBeNull();
  });
});
describe('U-MAIL: injected transport; no real email', () => {
  it.each(['https://evil.invalid/macros/s/x/exec','http://script.google.com/macros/s/x/exec','https://script.google.com/macros/s/x/exec?x=1','https://script.google.com:444/macros/s/x/exec','https://script.google.com/macros/s/x/exec#x','https://u@script.google.com/macros/s/x/exec','bad'])('rejects gateway %s', value => { expect(validGatewayUrl(value)).toBe(false); });
  it('sends the reset token in the link fragment using the injected SMTP transport', async () => {
    const send = vi.fn<typeof fetch>(async () => Response.json({data:{succeeded:1,failed:0}}));
    await sendPasswordResetEmail(smtp,'recipient@example.invalid','https://example.invalid/reset-password#token=abc',send);
    const [url,options] = send.mock.calls[0]; expect(url).toBe('https://api.smtp2go.com/v3/email/send');
    expect(options?.redirect).toBe('manual');
    const body = JSON.parse(String(options?.body)); expect(body.to).toEqual(['recipient@example.invalid']); expect(body.api_key).toBeUndefined(); expect(body.text_body).toContain('#token=abc');
  });
  it.each([{data:{succeeded:0,failed:1}},{data:{succeeded:1,failed:1}},{}])('rejects provider logical failure %j', async result => {
    await expect(sendPasswordResetEmail(smtp,'recipient@example.invalid','link',async()=>Response.json(result))).rejects.toThrow();
  });
  it('rejects non-json and HTTP failure responses', async () => {
    await expect(sendPasswordResetEmail(smtp,'recipient@example.invalid','link',async()=>new Response('failure',{status:500}))).rejects.toThrow();
  });
  it('follows only Google result redirects with a GET and no signed body', async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{status:302,headers:{location:'https://script.googleusercontent.com/result'}})).mockResolvedValueOnce(Response.json({ok:true}));
    await sendPasswordResetEmail(gateway,'a@example.invalid','https://example.invalid/reset-password#token=a',send);
    const body = JSON.parse(String(send.mock.calls[0][1]?.body)); expect(body.signature).toMatch(/^[a-f0-9]{64}$/); expect(body.nonce).toBeTruthy();
    expect(send.mock.calls[1][1]?.method).toBe('GET'); expect(send.mock.calls[1][1]?.body).toBeUndefined();
  });
  it.each(['https://evil.invalid/result','http://script.googleusercontent.com/result','https://u@script.googleusercontent.com/result','https://script.googleusercontent.com:444/result'])('does not forward signed requests to %s', async location => {
    const send=vi.fn<typeof fetch>(async()=>new Response(null,{status:303,headers:{location}}));
    await expect(sendPasswordResetEmail(gateway,'a@example.invalid','link',send)).rejects.toThrow(); expect(send).toHaveBeenCalledTimes(1);
  });
  it('rejects missing redirect locations, invalid config and a gateway refusal', async () => {
    await expect(sendPasswordResetEmail(gateway,'a@example.invalid','link',async()=>new Response(null,{status:302}))).rejects.toThrow();
    await expect(sendPasswordResetEmail({...gateway,gatewaySecret:'bad'},'a@example.invalid','link',async()=>Response.json({ok:true}))).rejects.toThrow();
    await expect(sendPasswordResetEmail(gateway,'a@example.invalid','link',async()=>Response.json({ok:false}))).rejects.toThrow();
  });
});
