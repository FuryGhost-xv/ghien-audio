import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
const base='http://127.0.0.1:3011';
const testIp='2001:db8:'+randomBytes(4).toString('hex')+'::1';
const pass='Sample-'+randomBytes(14).toString('hex');
function client(){return {jar:new Map(),email:'auth-test-'+randomUUID()+'@example.invalid'};}
const a=client(),b=client(),device=client();
async function req(client,path,input,status=200,origin=base){
 console.log('Checking '+path+' expected '+status);const r=await fetch(base+'/api/'+path,{signal:AbortSignal.timeout(15000),method:input===undefined?'GET':'POST',headers:{'CF-Connecting-IP':testIp,Origin:origin,Cookie:[...client.jar].map(([k,v])=>k+'='+v).join('; '),'Content-Type':'application/json',Connection:'close'},body:input===undefined?undefined:JSON.stringify(input)});
 for(const header of r.headers.getSetCookie()){const pair=header.split(';')[0],i=pair.indexOf('=');if(pair.slice(i+1))client.jar.set(pair.slice(0,i),pair.slice(i+1));else client.jar.delete(pair.slice(0,i));}
 const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return {data,r};
}
let userA,userB;
const catalog=(await req(a,'catalog')).data;assert.ok(catalog.novels.length);
let novelId,chapter;for(const n of catalog.novels){const d=(await req(a,'novels/'+n.id)).data;if(d.chapters[0]?.audioUrl){novelId=n.id;chapter=d.chapters[0];break;}}assert.ok(chapter);
assert.equal((await req(a,'auth/session')).data.user,null);
await req(a,'progress',{chapterId:chapter.id,novelId,positionSeconds:8},410);
await req(a,'listening/completed',{chapterId:chapter.id,novelId});
const list=(await req(a,'collections',{action:'create',name:'Danh sách khách',novelId})).data;
await req(a,'library',{novelId,kind:'favorite',active:true});
await req(a,'auth/register',{name:'A',email:'invalid',password:'short'},400);
const registered=await req(a,'auth/register',{name:'Người nghe A',email:a.email.toUpperCase(),password:pass,importGuest:true,remember:true});userA=registered.data.user;
assert.equal(userA.email,a.email);assert.ok(a.jar.get('ghien_session'));assert.ok(registered.r.headers.getSetCookie().some(v=>v.includes('ghien_session')&&/HttpOnly/i.test(v)&&/SameSite=Lax/i.test(v)&&/Secure/i.test(v)));
assert.equal((await req(a,'auth/session')).data.user.id,userA.id);
assert.deepEqual((await req(a,'progress')).data.items,[]);assert.equal((await req(a,'profile')).data.stats.listened,1);
assert.equal((await req(a,'collections')).data.collections[0].name,'Danh sách khách');
assert.equal((await req(a,'library')).data.favorites[0].id,novelId);
await req(b,'auth/register',{name:'Người nghe B',email:b.email,password:pass});userB=(await req(b,'auth/session')).data.user;
assert.equal((await req(b,'collections')).data.collections.length,0);
assert.equal((await req(b,'progress')).data.items.length,0);
assert.equal((await req(b,'library')).data.favorites.length,0);
await req(b,'collections',{action:'delete',id:(await req(a,'collections')).data.collections[0].id},404);
await req(device,'auth/login',{email:a.email,password:'incorrect-password'},401);
await req(device,'auth/login',{email:a.email,password:pass});
assert.equal((await req(device,'collections')).data.collections[0].name,'Danh sách khách');
const oldSession=a.jar.get('ghien_session');await req(a,'auth/logout',{});assert.equal((await req(a,'auth/session')).data.user,null);
a.jar.set('ghien_session',oldSession);assert.equal((await req(a,'auth/session')).data.user,null);
await req(a,'auth/register',{name:'Duplicate',email:a.email,password:pass},409);
await req(device,'auth/login',{email:'missing-'+randomUUID()+'@example.invalid',password:pass},401);
await req(b,'auth/session',{},405);

const limitedEmail='limited-'+randomUUID()+'@example.invalid';
for(let i=0;i<10;i++)await req(b,'auth/login',{email:limitedEmail,password:pass},401);
await req(b,'auth/login',{email:limitedEmail,password:pass},429);

// Registration names: count visible characters without whitespace; persist trimmed NFC text.
await req(client(),'auth/register',{name:'a '.repeat(17),email:client().email,password:pass},400);
await req(client(),'auth/register',{name:'  a  ',email:client().email,password:pass},400);
await req(client(),'auth/register',{name:'     ',email:client().email,password:pass},400);
const named=client(),withSpaces='  '+Array.from({length:16},()=> 'a').join(' ')+'   ';
const acceptedName=(await req(named,'auth/register',{name:withSpaces,email:named.email,password:pass})).data.user;
assert.equal(acceptedName.name,withSpaces.trim());assert.equal((await req(named,'auth/session')).data.user.name,withSpaces.trim());
const vietnamese=client(),decomposed=('a\u0301 ').repeat(16)+'  ';
assert.equal((await req(vietnamese,'auth/register',{name:decomposed,email:vietnamese.email,password:pass})).data.user.name,decomposed.normalize('NFC').trim());
const emoji=client();assert.equal((await req(emoji,'auth/register',{name:'😀'.repeat(16)+' ',email:emoji.email,password:pass})).data.user.name,'😀'.repeat(16));
console.log('PASS registration name boundary: 17 rejected, whitespace-only/one character rejected, 16 accepted excluding spaces, trailing spaces removed, Vietnamese combining marks and emoji counted as characters.');

await req(client(),'auth/forgot-password',{email:'malformed'},400);
const resetKnown=await req(client(),'auth/forgot-password',{email:b.email},503);
const resetUnknown=await req(client(),'auth/forgot-password',{email:'unknown-'+randomUUID()+'@example.invalid'},503);
assert.equal(resetKnown.data.error.message,resetUnknown.data.error.message);
assert.ok(resetKnown.data.error.message.includes('đang được thiết lập'));
await req(client(),'auth/reset-password',{token:'wrong',password:pass},400);
await req(client(),'auth/reset-password',{token:'0'.repeat(64),password:pass},400);
assert.equal((await req(b,'auth/session')).data.user.id,userB.id);
console.log('PASS recovery API validation and transparent, non-enumerating unconfigured-mail response; current password/session unchanged.');
await req(b,'auth/login',{email:b.email,password:pass},403,'https://evil.example');
console.log('PASS rate limiting, registration, validation, case-normalized email, password verification, secure session, guest import, cross-device persistence, account isolation, logout revocation, duplicates, unknown email, methods and CSRF.');
console.log('LOCAL_TEST_USER_IDS='+[userA.id,userB.id].join(','));