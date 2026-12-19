import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { preparePasswordReset, deliverPasswordReset, resetPassword } from '../../features/accounts/server/password-reset';
import { verifyPassword, hashPassword } from '../../features/accounts/server/password-crypto';
import { createDatabase, seedUser, signIn, USER_A, USER_B } from '../support/storage';
import { digest, request } from '../support/runtime';
import type { MailConfiguration } from '../../features/accounts/server/reset-mail';
let store:ReturnType<typeof createDatabase>;
const config:MailConfiguration={provider:'smtp2go',apiKey:'api-'+ 'x'.repeat(32),sender:'sender@example.invalid',siteOrigin:'https://example.invalid'};
const password='Reset-QA-password-2026';
beforeEach(async()=>{store=createDatabase();seedUser(store.sql,USER_A,'ADMIN',await hashPassword('Old-QA-password-2026'));seedUser(store.sql,USER_B);});
afterEach(()=>store.close());
async function deliver(address='a@example.invalid') {
  let captured=''; await deliverPasswordReset(store.db,address,config,async(_config,_address,link)=>{captured=link;});
  return {link:captured,token:new URLSearchParams(new URL(captured).hash.slice(1)).get('token')!};
}
describe('I-RESET: actual SQLite transactions; delivery capture only',()=>{
  it('normalizes email, rejects unknown input fields and fails uniformly when unconfigured',async()=>{
    expect(await preparePasswordReset(store.db,request('auth/forgot-password'),{email:' NORMALIZED@EXAMPLE.INVALID '},config)).toBe('normalized@example.invalid');
    await expect(preparePasswordReset(store.db,request('auth/forgot-password'),{email:'bad'},config)).rejects.toMatchObject({status:400});
    await expect(preparePasswordReset(store.db,request('auth/forgot-password'),{email:'a@example.invalid',redirect:'https://evil.invalid'},config)).rejects.toMatchObject({status:400});
    for(const email of ['a@example.invalid','unknown@example.invalid']) await expect(preparePasswordReset(store.db,request('auth/forgot-password'),{email},null)).rejects.toMatchObject({status:503});
  });
  it('limits repeated recovery requests even across source IP changes',async()=>{
    await preparePasswordReset(store.db,request('auth/forgot-password'),{email:'a@example.invalid'},config);
    await expect(preparePasswordReset(store.db,request('auth/forgot-password','GET',undefined,{'cf-connecting-ip':'192.0.2.2'}),{email:'a@example.invalid'},config)).rejects.toMatchObject({status:429});
  });
  it('does not spend request limits while email delivery is unconfigured',async()=>{
    const input={email:'a@example.invalid'},req=request('auth/forgot-password');
    for(let i=0;i<4;i++)await expect(preparePasswordReset(store.db,req,input,null)).rejects.toMatchObject({status:503});
    expect(store.sql.prepare("SELECT COUNT(*) n FROM auth_state WHERE kind='LIMIT'").get()?.n).toBe(0);
    await expect(preparePasswordReset(store.db,req,input,config)).resolves.toBe(input.email);
    await expect(preparePasswordReset(store.db,req,input,config)).rejects.toMatchObject({status:429});
  });
  it('stores only hash, expires after 30 minutes and keeps token out of URL query',async()=>{
    const {link,token}=await deliver(),url=new URL(link),row=store.sql.prepare("SELECT *,key AS token_hash FROM auth_state WHERE kind='RESET'").get()!;
    expect(url.origin).toBe(config.siteOrigin);expect(url.pathname).toBe('/reset-password');expect(url.search).toBe('');
    expect(row.token_hash).toBe(digest(token));expect(row.token_hash).not.toBe(token);
    expect(Date.parse(String(row.expires_at))-Date.parse(String(row.created_at))).toBe(1800000);
  });
  it('does not send to unknown email and removes unusable tokens after failed delivery',async()=>{
    let sent=false;await deliverPasswordReset(store.db,'unknown@example.invalid',config,async()=>{sent=true;});expect(sent).toBe(false);
    await expect(deliverPasswordReset(store.db,'a@example.invalid',config,async()=>{throw new Error('transport failure');})).rejects.toThrow();
    expect(store.sql.prepare("SELECT COUNT(*) n FROM auth_state WHERE kind='RESET'").get()?.n).toBe(0);
  });
  it('rejects expired/malformed tokens and invalid password lengths',async()=>{
    const {token}=await deliver(); store.sql.prepare("UPDATE auth_state SET expires_at=? WHERE kind='RESET'").run(new Date(0).toISOString());
    await expect(resetPassword(store.db,request('auth/reset-password'),{token,password})).rejects.toMatchObject({status:400});
    await expect(resetPassword(store.db,request('auth/reset-password'),{token:'bad',password})).rejects.toMatchObject({status:400});
    await expect(resetPassword(store.db,request('auth/reset-password'),{token,password:'short'})).rejects.toMatchObject({status:400});
    await expect(resetPassword(store.db,request('auth/reset-password'),{token:'0'.repeat(64),password})).rejects.toMatchObject({status:400});
  });
  it('permits exactly one concurrent redemption, invalidates sibling links, revokes only that user sessions',async()=>{
    const {token}=await deliver(),sibling=await deliver();signIn(store.sql,USER_A);signIn(store.sql,USER_B);
    const results=await Promise.allSettled([resetPassword(store.db,request('auth/reset-password'),{token,password}),resetPassword(store.db,request('auth/reset-password'),{token,password:'Rival-QA-password-2026'})]);
    expect(results.filter(result=>result.status==='fulfilled')).toHaveLength(1);
    const user=store.sql.prepare("SELECT * FROM users WHERE id=?").get(USER_A)!;
    expect(await verifyPassword(results[0].status==='fulfilled'?password:'Rival-QA-password-2026',String(user.password_hash))).toBe(true);
    expect(user.role).toBe('ADMIN');expect(user.email).toBe('a@example.invalid');
    expect(store.sql.prepare("SELECT COUNT(*) n FROM auth_state WHERE kind='SESSION' AND user_id=?").get(USER_A)?.n).toBe(0);
    expect(store.sql.prepare("SELECT COUNT(*) n FROM auth_state WHERE kind='SESSION' AND user_id=?").get(USER_B)?.n).toBe(1);
    expect(store.sql.prepare("SELECT COUNT(*) n FROM auth_state WHERE kind='RESET'").get()?.n).toBe(0);
    for(const consumed of [token,sibling.token]) await expect(resetPassword(store.db,request('auth/reset-password'),{token:consumed,password})).rejects.toMatchObject({status:400});
  });
  it('limits global outbound quota before invoking a transport',async()=>{
    for(let i=0;i<20;i++)await deliverPasswordReset(store.db,'a@example.invalid',config,async()=>{});
    await expect(deliverPasswordReset(store.db,'a@example.invalid',config,async()=>{throw new Error('must not reach transport');})).rejects.toMatchObject({status:429});
  });
});
