import assert from 'node:assert/strict';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import { selectRecent } from '../features/catalog/domain/home-recent.ts';
const previous=existsSync('outputs/admin-ui-test.json')?JSON.parse(readFileSync('outputs/admin-ui-test.json','utf8')):null;
const base='http://127.0.0.1:3011',token=readFileSync('outputs/admin-test-token.txt','utf8').trim(),pass=previous?.password||'Test-'+randomBytes(18).toString('hex');
const admin={jar:new Map(),email:previous?.email||'admin-test-'+randomUUID()+'@example.invalid'},reader={jar:new Map(),email:'reader-test-'+randomUUID()+'@example.invalid'},guest={jar:new Map()};
async function req(c,path,body,status=200,extra={}){console.log('Checking '+path+' expected '+status);const r=await fetch(base+'/api/'+path,{signal:AbortSignal.timeout(15000),method:body===undefined?'GET':'POST',headers:{Origin:base,'CF-Connecting-IP':'2001:db8:'+randomBytes(4).toString('hex')+'::1',Cookie:[...c.jar].map(([k,v])=>k+'='+v).join('; '),'Content-Type':'application/json',...extra},body:body===undefined?undefined:JSON.stringify(body)});for(const h of r.headers.getSetCookie()){const pair=h.split(';')[0],i=pair.indexOf('=');if(pair.slice(i+1))c.jar.set(pair.slice(0,i),pair.slice(i+1));else c.jar.delete(pair.slice(0,i));}const data=await r.json();assert.equal(r.status,status,path+' '+JSON.stringify(data));return data;}
async function sync(path,body,status=200){return req(guest,'sync'+path,body,status,{Authorization:'Bearer '+token});}
await req(guest,'admin/dashboard',undefined,401);
if(previous)await req(admin,'auth/login',{email:admin.email,password:pass});else await req(admin,'auth/register',{email:admin.email,name:'Quản trị kiểm thử',password:pass});
await req(reader,'auth/register',{email:reader.email,name:'Người nghe kiểm thử',password:pass,role:'ADMIN'});
assert.equal((await req(reader,'auth/session')).user.role,'LISTENER');
await req(reader,'admin/dashboard',undefined,403);
await req(reader,'admin/home',{config:{mode:'auto',ids:[]},revision:0},403);

await sync('/admin-bootstrap',{email:admin.email});
await sync('/admin-bootstrap',{email:reader.email},409);
assert.equal((await req(admin,'auth/session')).user.role,'ADMIN');
const initial=await req(admin,'admin/dashboard');
const oldHome=initial.home;
const novelId=randomUUID(),chapterId=randomUUID(),bytes=Buffer.from('LOCAL TEST AUDIO ONLY'),audioKey=novelId+'/'+chapterId+'/'+createHash('sha256').update(bytes).digest('hex')+'.mp3';
let r=await fetch(base+'/api/sync/audio/'+audioKey,{method:'PUT',headers:{Authorization:'Bearer '+token,'Content-Type':'audio/mpeg','Content-Length':String(bytes.length)},body:bytes});assert.equal(r.status,200);
const source={novel:{id:novelId,title:'Truyện kiểm thử local',author:'Test',alternativeTitle:null,sourceLanguage:'vi',description:'Nội dung kiểm thử',genres:['Truyện ngắn'],tags:[],status:'ONGOING',chapterCount:1,totalDurationSeconds:30,listeningCount:0,followers:0,updatedAt:'2026-01-01T00:00:00.000Z'},chapters:[{id:chapterId,novelId,number:1,title:'Chương thử',status:'PUBLISHED',durationSeconds:30,publishedAt:'2026-01-01T00:00:00.000Z',audioKey}]};
await sync('',source);
let dashboard=await req(admin,'admin/dashboard'),novel=dashboard.novels.find(n=>n.id===novelId);
const fields={title:'Tên chỉnh trên cloud',author:source.novel.author,alternativeTitle:null,description:'Mô tả mới',genres:source.novel.genres,tags:[],status:'COMPLETED'};
const payload={fields,revision:novel.revision,visible:false,markUpdated:true};
await req(reader,'admin/novels/'+novelId,payload,403);
await req(admin,'admin/novels/'+novelId,{...payload,fields:{...fields,role:'ADMIN'}},400);
const saved=await req(admin,'admin/novels/'+novelId,payload);assert.equal(saved.novel.title,fields.title);
await req(admin,'admin/novels/'+novelId,payload,409);
await req(guest,'novels/'+novelId,undefined,404);
assert.ok(!(await req(guest,'catalog')).novels.some(n=>n.id===novelId));
assert.ok(!(await req(guest,'catalog/all')).novels.some(n=>n.id===novelId));
assert.ok(!(await req(guest,'rankings')).items.some(n=>n.novel.id===novelId));
r=await fetch(base+'/api/media/'+audioKey);assert.equal(r.status,404);
// Re-publishing preserves cloud metadata/visibility and advances the revision.
source.novel.title='Tên từ local';source.novel.author='Tác giả mới từ local';source.novel.updatedAt='2026-10-10T00:00:00.000Z';await sync('',source);
dashboard=await req(admin,'admin/dashboard');novel=dashboard.novels.find(n=>n.id===novelId);assert.equal(novel.title,fields.title);assert.equal(novel.visible,false);assert.equal(novel.author,source.novel.author);assert.equal(novel.updatedAt,source.novel.updatedAt);
await req(admin,'admin/novels/'+novelId,{revision:novel.revision,visible:true,fields:{...fields,author:novel.author}});
assert.equal((await req(guest,'novels/'+novelId)).novel.title,fields.title);
const home1=await req(admin,'admin/home',{config:{mode:'priority',ids:[novelId]},revision:oldHome.revision});
assert.deepEqual((await req(guest,'catalog')).homeRecent.ids,[novelId]);
await req(admin,'admin/home',{config:{mode:'auto',ids:[]},revision:oldHome.revision},409);
const afterConflict=await req(admin,'admin/dashboard');assert.equal(afterConflict.audit.filter(a=>a.action==='home.save').length,(initial.audit.filter(a=>a.action==='home.save').length)+1);
await req(admin,'admin/home',{config:{mode:'priority',ids:[novelId,novelId]},revision:home1.revision},400);
await req(admin,'admin/home',{config:{mode:'priority',ids:[randomUUID()]},revision:home1.revision},400);
await req(admin,'admin/home',{config:oldHome.config,revision:home1.revision});

r=await fetch(base+'/api/sync/novels/'+novelId,{method:'DELETE',headers:{Authorization:'Bearer '+token}});assert.equal(r.status,200);
const nine=Array.from({length:9},(_,i)=>({id:String(i),updatedAt:new Date(i*86400000).toISOString()}));assert.deepEqual(selectRecent(nine,{mode:'priority',ids:nine.map(n=>n.id)}).map(n=>n.id),['8','7','6','5','4','3','2','1']);
await req(admin,'admin/home',{config:oldHome.config,revision:home1.revision+1},403,{Origin:'https://evil.example'});
await req(reader,'sync/admin-bootstrap',{email:reader.email},401);
writeFileSync('outputs/admin-ui-test.json',JSON.stringify({email:admin.email,password:pass}));
console.log('PASS admin access, listener isolation, first-admin bootstrap, metadata validation, hide/show/media, sync overrides, optimistic concurrency, atomic audit, D1 settings, 8-of-9 priorities, CSRF. Local test story removed; previous home configuration restored.');
