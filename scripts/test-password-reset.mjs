import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync,mkdirSync} from 'node:fs';
import {build} from 'esbuild';
mkdirSync('outputs',{recursive:true});
await build({entryPoints:['features/accounts/server/password-reset.ts','features/accounts/server/password-crypto.ts','features/accounts/server/reset-mail.ts'],outdir:'outputs/reset-tests',bundle:true,platform:'node',format:'esm'});
const {preparePasswordReset,deliverPasswordReset,resetPassword}=await import('../outputs/reset-tests/password-reset.js');
const {hashPassword,verifyPassword}=await import('../outputs/reset-tests/password-crypto.js');
const {sendPasswordResetEmail}=await import('../outputs/reset-tests/reset-mail.js');
const sql=new DatabaseSync(':memory:');
sql.exec('PRAGMA foreign_keys=ON');
for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')&&!f.includes('_seed_')).sort())sql.exec(readFileSync('drizzle/'+file,'utf8'));
class Statement{
 constructor(query,args=[]){this.query=query;this.args=args;}
 bind(...args){return new Statement(this.query,args);}
 first(){return sql.prepare(this.query).get(...this.args)||null;}
 all(){return {results:sql.prepare(this.query).all(...this.args)};}
 run(){const stmt=sql.prepare(this.query);if(/RETURNING/i.test(this.query)){const results=stmt.all(...this.args);return {results,meta:{changes:results.length}};}const result=stmt.run(...this.args);return {results:[],meta:{changes:Number(result.changes)}};}
}
const db={prepare:query=>new Statement(query),batch:async statements=>{sql.exec('BEGIN');try{const results=statements.map(s=>s.run());sql.exec('COMMIT');return results;}catch(error){sql.exec('ROLLBACK');throw error;}}};
const old='Old-'+randomBytes(16).toString('hex'),newPassword='New-'+randomBytes(16).toString('hex'),encoded=await hashPassword(old);
sql.prepare("INSERT INTO users(id,email,name,password_hash,created_at,role) VALUES(?,?,?,?,?,?)").run('a','reset-a@example.invalid','Test A',encoded,new Date().toISOString(),'ADMIN');
sql.prepare("INSERT INTO users(id,email,name,password_hash,created_at) VALUES(?,?,?,?,?)").run('b','reset-b@example.invalid','Test B',encoded,new Date().toISOString());
const config={apiKey:'api-'+ 'x'.repeat(32),sender:'sender@example.invalid',siteOrigin:'https://example.invalid'};
const request=ip=>new Request('https://example.invalid/api/auth/forgot-password',{headers:{'cf-connecting-ip':ip}});
const req=request('2001:db8::1');
await assert.rejects(preparePasswordReset(db,req,{email:'wrong'},null),e=>e.status===400);
for(const email of ['reset-a@example.invalid','missing@example.invalid'])await assert.rejects(preparePasswordReset(db,req,{email},null),e=>e.status===503&&e.message.includes('đang được thiết lập'));
assert.equal(await preparePasswordReset(db,request('2001:db8::2'),{email:' NORMALIZED@EXAMPLE.INVALID '},config),'normalized@example.invalid');
await assert.rejects(preparePasswordReset(db,request('2001:db8::3'),{email:'normalized@example.invalid'},config),e=>e.status===429);
await assert.rejects(preparePasswordReset(db,req,{email:'a@example.invalid',redirect:'https://evil.invalid'},config),e=>e.status===400);
let received;
const capture=async(c,address,link)=>{received={address,link};};
await deliverPasswordReset(db,'reset-a@example.invalid',config,capture);
assert.equal(received.address,'reset-a@example.invalid');
const url=new URL(received.link),token=new URLSearchParams(url.hash.slice(1)).get('token');
assert.equal(url.origin,config.siteOrigin);assert.equal(url.pathname,'/reset-password');assert.equal(url.search,'');assert.match(token,/^[a-f0-9]{64}$/);
const row=sql.prepare("SELECT *,key AS token_hash FROM auth_state WHERE kind='RESET'").get();assert.notEqual(row.token_hash,token);assert.equal(row.token_hash,createHash('sha256').update(token).digest('hex'));assert.equal(Date.parse(row.expires_at)-Date.parse(row.created_at),1800000);
const before=sql.prepare("SELECT count(*) AS n FROM auth_state WHERE kind='RESET'").get().n;
let missingSent=false;await deliverPasswordReset(db,'missing@example.invalid',config,async()=>{missingSent=true;});assert.equal(missingSent,false);
await assert.rejects(deliverPasswordReset(db,'reset-a@example.invalid',config,async()=>{throw new Error('Provider failed');}));assert.equal(sql.prepare("SELECT count(*) AS n FROM auth_state WHERE kind='RESET'").get().n,before);
const expired=randomBytes(32).toString('hex'),expiredHash=createHash('sha256').update(expired).digest('hex');
sql.prepare("INSERT INTO auth_state(kind,key,user_id,created_at,expires_at) VALUES('RESET',?,?,?,?)").run(expiredHash,'a',new Date(0).toISOString(),new Date(1).toISOString());
await assert.rejects(resetPassword(db,req,{token:expired,password:newPassword}),e=>e.status===400);
await assert.rejects(resetPassword(db,req,{token,password:'short'}),e=>e.status===400);
await assert.rejects(resetPassword(db,req,{token:'0'.repeat(64),password:newPassword}),e=>e.status===400);
sql.prepare("INSERT INTO auth_state(kind,key,user_id,expires_at) VALUES('SESSION',?,?,?)").run('session-a','a',new Date(Date.now()+600000).toISOString());
sql.prepare("INSERT INTO auth_state(kind,key,user_id,expires_at) VALUES('SESSION',?,?,?)").run('session-b','b',new Date(Date.now()+600000).toISOString());
await deliverPasswordReset(db,'reset-a@example.invalid',config,capture);
const secondToken=new URLSearchParams(new URL(received.link).hash.slice(1)).get('token');
const rivalPassword='Other-'+randomBytes(16).toString('hex');
const race=await Promise.allSettled([resetPassword(db,req,{token,password:newPassword}),resetPassword(db,req,{token,password:rivalPassword})]);
assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
const changed=sql.prepare("SELECT * FROM users WHERE id=?").get('a');assert.equal(await verifyPassword(race[0].status==='fulfilled'?newPassword:rivalPassword,changed.password_hash),true);assert.equal(await verifyPassword(old,changed.password_hash),false);assert.equal(changed.role,'ADMIN');assert.equal(changed.email,'reset-a@example.invalid');
assert.equal(sql.prepare("SELECT count(*) AS n FROM auth_state WHERE kind='SESSION' AND user_id=?").get('a').n,0);assert.equal(sql.prepare("SELECT count(*) AS n FROM auth_state WHERE kind='SESSION' AND user_id=?").get('b').n,1);
assert.equal(sql.prepare("SELECT count(*) AS n FROM auth_state WHERE kind='RESET' AND user_id=?").get('a').n,0);
await assert.rejects(resetPassword(db,req,{token,password:old}),e=>e.status===400);
await assert.rejects(resetPassword(db,req,{token:secondToken,password:old}),e=>e.status===400);
let outbound;
await sendPasswordResetEmail(config,'reset-a@example.invalid','https://example.invalid/reset-password#token='+token,async(url,init)=>{outbound={url,init};return Response.json({data:{succeeded:1,failed:0}});});
assert.equal(outbound.url,'https://api.smtp2go.com/v3/email/send');assert.equal(outbound.init.headers['X-Smtp2go-Api-Key'],config.apiKey);assert.equal(outbound.init.redirect,'manual');
const body=JSON.parse(outbound.init.body);assert.deepEqual(body.to,['reset-a@example.invalid']);assert.ok(body.text_body.includes('#token='+token));assert.ok(body.text_body.includes('30 phút'));assert.equal(body.api_key,undefined);
for(const result of [{data:{succeeded:0,failed:1}},{data:{succeeded:1,failed:1}},{}])await assert.rejects(sendPasswordResetEmail(config,'reset-a@example.invalid',received.link,async()=>Response.json(result)));
await assert.rejects(sendPasswordResetEmail(config,'reset-a@example.invalid',received.link,async()=>new Response('failure',{status:500})));
sql.exec("DELETE FROM auth_state WHERE kind='LIMIT'");
for(let i=0;i<20;i++)await deliverPasswordReset(db,'reset-b@example.invalid',config,async()=>{});
await assert.rejects(deliverPasswordReset(db,'reset-b@example.invalid',config,async()=>{assert.fail('Quota must block delivery');}),e=>e.status===429);
console.log('PASS reset validation, uniform unconfigured responses, rate limits, token hashing, 30-minute expiry, email failure cleanup, unknown email, atomic concurrent redemption, one-time use, session revocation, other-account isolation, mail API validation and free-plan quota guard. No emails sent.');
sql.close();
