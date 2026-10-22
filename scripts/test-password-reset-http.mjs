import assert from 'node:assert/strict';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const base='http://127.0.0.1:3011',ip='2001:db8:'+randomBytes(4).toString('hex')+'::1';
const email='recovery-http-'+randomUUID()+'@example.invalid',oldPassword='Old-'+randomBytes(16).toString('hex'),newPassword='New-'+randomBytes(16).toString('hex');
const jar=new Map();
async function call(path,body,status=200,cookie){
 const response=await fetch(base+'/api/auth/'+path,{method:body===undefined?'GET':'POST',headers:{Origin:base,'CF-Connecting-IP':ip,'Content-Type':'application/json',Cookie:cookie??[...jar].map(([k,v])=>k+'='+v).join('; '),Connection:'close'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 const data=await response.json();assert.equal(response.status,status,JSON.stringify(data));
 if(cookie===undefined)for(const header of response.headers.getSetCookie()){const [key,value]=header.split(';')[0].split('=');if(value)jar.set(key,value);else jar.delete(key);}
 return {data,response};
}
const user=(await call('register',{email,name:'Recovery Test',password:oldPassword})).data.user;
const oldCookie=[...jar].map(([k,v])=>k+'='+v).join('; ');
const token=randomBytes(32).toString('hex'),tokenHash=createHash('sha256').update(token).digest('hex');
const second=randomBytes(32).toString('hex'),secondHash=createHash('sha256').update(second).digest('hex');
const created=new Date().toISOString(),expiry=new Date(Date.now()+1800000).toISOString();
// Only synthetic local account IDs and hashed test tokens reach this seed command.
const command=`INSERT INTO auth_state(kind,key,user_id,created_at,expires_at) VALUES('RESET','${tokenHash}','${user.id}','${created}','${expiry}'); INSERT INTO auth_state(kind,key,user_id,created_at,expires_at) VALUES('RESET','${secondHash}','${user.id}','${created}','${expiry}');`;
execFileSync(process.execPath,['--import','./scripts/sites-env.mjs','./node_modules/wrangler/bin/wrangler.js','d1','execute','DB','--local','--config','dist/server/wrangler.json','--persist-to','.wrangler/state','--command',command],{stdio:'pipe'});
const changed=await call('reset-password',{token,password:newPassword});assert.ok(changed.response.headers.getSetCookie().some(s=>s.startsWith('ghien_session=')&&s.includes('Max-Age=0')));
assert.equal((await call('session',undefined,200,oldCookie)).data.user,null);
await call('login',{email,password:oldPassword},401);
assert.equal((await call('login',{email,password:newPassword})).data.user.id,user.id);
await call('reset-password',{token,password:oldPassword},400);
await call('reset-password',{token:second,password:oldPassword},400);
assert.equal((await call('session')).data.user.id,user.id);
console.log('PASS actual local D1/HTTP password reset, cookie clearing, old password rejection, new password login, old session revocation and both reset links invalidated. Synthetic account only; no emails sent.');
