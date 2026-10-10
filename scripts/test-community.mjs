import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const base='http://127.0.0.1:3011';
const pass='Community-'+randomBytes(15).toString('hex');
const ip='2001:db8:1234::'+randomBytes(2).toString('hex');
const client=()=>({jar:new Map(),email:'community-'+randomUUID()+'@example.invalid'});
const a=client(),b=client(),guest=client();
async function request(who,path,input,status=200,options={}){
 console.log('Check '+path+' '+status);
 const r=await fetch(base+'/api/'+path,{signal:AbortSignal.timeout(15000),method:input===undefined?'GET':'POST',headers:{Origin:options.origin||base,Cookie:[...who.jar].map(([k,v])=>k+'='+v).join('; '),'Content-Type':options.type||'application/json','CF-Connecting-IP':ip,Connection:'close'},body:input===undefined?undefined:input instanceof Uint8Array?input:JSON.stringify(input)});
 for(const cookie of r.headers.getSetCookie()){const pair=cookie.split(';')[0],idx=pair.indexOf('=');who.jar.set(pair.slice(0,idx),pair.slice(idx+1));}
 const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;
}
function sql(value){execFileSync(process.execPath,['--import','./scripts/sites-env.mjs','./node_modules/wrangler/bin/wrangler.js','d1','execute','DB','--local','--config','dist/server/wrangler.json','--persist-to','.wrangler/state','--command',value],{stdio:'pipe'});}
let ids=[];let novelId;
try{
 const catalog=await request(guest,'catalog');novelId=catalog.novels[0].id;
 await request(guest,'profile',undefined,401);
 await request(guest,'comments?mine=1',undefined,401);
 await request(guest,'comments',{action:'create',novelId,body:'Anonymous'},401);
 await request(guest,'profile/avatar',new Uint8Array([1,2,3]),401,{type:'image/webp'});

 const userA=(await request(a,'auth/register',{name:'Người nghe A',email:a.email,password:pass})).user;
 const userB=(await request(b,'auth/register',{name:'Người nghe B',email:b.email,password:pass})).user;ids=[userA.id,userB.id];
 assert.equal((await request(a,'auth/session')).user.id,userA.id);
 await request(a,'comments',{action:'create',novelId,body:'    '},400);
 await request(a,'comments',{action:'create',novelId,body:'x'.repeat(2001)},400);
 await request(a,'comments',{action:'create',novelId,body:'Wrong origin'},403,{origin:'https://evil.example'});
 const body='  Câu chuyện rất hay. <script>alert(1)</script>  ';
 await request(a,'comments',{action:'create',novelId,body});
 let item=(await request(guest,'comments?novelId='+novelId)).items.find(x=>x.author.id===userA.id);
 assert.equal(item.body,body.trim());assert.equal(item.author.name,userA.name);assert.ok(!JSON.stringify(item).includes(a.email));
 assert.equal((await request(a,'profile')).stats.comments,1);
 await request(a,'comments',{action:'create',novelId,body:'Spam'},429);
 await request(b,'comments',{action:'edit',id:item.id,updatedAt:item.updatedAt,body:'Other account'},404);
 await request(b,'comments',{action:'remove',id:item.id},404);
 await request(a,'comments',{action:'edit',id:item.id,updatedAt:'old',body:'Conflict'},409);
 await request(a,'comments',{action:'edit',id:item.id,updatedAt:item.updatedAt,body:'Đã sửa cảm nhận.'});
 item=(await request(a,'comments?mine=1')).items[0];assert.equal(item.body,'Đã sửa cảm nhận.');assert.equal(item.novel.id,novelId);
 assert.equal((await request(b,'comments?mine=1')).total,0);
 assert.equal((await request(a,'comments',{action:'remove',id:item.id})).canUndo,true);
 assert.equal((await request(a,'comments?mine=1')).total,0);
 await request(b,'comments',{action:'restore',id:item.id},404);
 await request(a,'comments',{action:'restore',id:item.id});
 sql(`UPDATE users SET role='ADMIN' WHERE id='${userB.id}'`);
 await request(b,'comments',{action:'remove',id:item.id});
 await request(a,'comments',{action:'restore',id:item.id},403);
 await request(a,'profile',{name:'a'.repeat(17),bio:''},400);
 await request(a,'profile',{name:'New name',bio:'',userId:userB.id},400);
 await request(a,'profile',{name:'a '.repeat(16)+'   ',bio:'  Tôi thích truyện ngắn.  '});
 const profile=(await request(a,'profile')).user;assert.equal(profile.name,Array(16).fill('a').join(' '));assert.equal(profile.bio,'Tôi thích truyện ngắn.');
 assert.equal((await request(a,'auth/session')).user.name,profile.name);
 assert.equal((await request(b,'profile')).user.name,userB.name);
 await request(a,'profile',{name:'Valid name',bio:'cross site'},403,{origin:'https://evil.example'});
 await request(a,'profile/avatar',new Uint8Array([1,2,3]),400,{type:'image/svg+xml'});
 await request(a,'profile/avatar',new Uint8Array(40),400,{type:'image/webp'});
 // Valid single-pixel WebP fixture; no personal image is uploaded by these tests.
 const image=new Uint8Array(Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA','base64'));
 const uploaded=await request(a,'profile/avatar',image,200,{type:'image/webp'});assert.ok(uploaded.user.avatarUrl.includes('/avatar/'));
 const media=await fetch(base+uploaded.user.avatarUrl);assert.equal(media.status,200);assert.equal(media.headers.get('content-type'),'image/webp');assert.equal(media.headers.get('x-content-type-options'),'nosniff');
 const privateMedia=await fetch(base+'/api/profile/media/profiles/'+userB.id+'/avatar/'+uploaded.user.avatarUrl.split('/').at(-1));assert.equal(privateMedia.status,404);
 await request(a,'profile/banner',image,200,{type:'image/webp'});
 await request(a,'profile',{name:'Valid name',bio:profile.bio,removeAvatar:true,removeBanner:true});assert.equal((await request(a,'auth/session')).user.avatarUrl,null);assert.equal((await fetch(base+uploaded.user.avatarUrl)).status,404);
 const values=Array.from({length:22},(_,i)=>`('${randomUUID()}','${novelId}','${userA.id}','Pagination ${i}','2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z')`).join(',');
 sql('INSERT INTO comments(id,novel_id,user_id,body,created_at,updated_at) VALUES '+values);
 const first=await request(a,'comments?mine=1&page=1'),second=await request(a,'comments?mine=1&page=2');assert.equal(first.items.length,20);assert.equal(second.items.length,2);assert.equal(first.pages,2);assert.equal(new Set([...first.items,...second.items].map(x=>x.id)).size,22);
 await request(guest,'comments?novelId='+novelId+'&page=-1',undefined,400);
 sql(`UPDATE novels SET visible=0 WHERE id='${novelId}'`);
 await request(guest,'comments?novelId='+novelId,undefined,404);
 await request(b,'comments',{action:'create',novelId,body:'Hidden novel'},404);
 sql(`UPDATE novels SET visible=1 WHERE id='${novelId}'`);
 console.log('PASS: login-required posting/profile uploads; CSRF; ownership and moderator removal; reversible removal; validation; pagination; email privacy; profile name limits; image format, R2 delivery and removal; hidden novels.');
}finally{
 if(novelId)sql(`UPDATE novels SET visible=1 WHERE id='${novelId}'`);
 if(ids.length)sql(`DELETE FROM users WHERE id IN (${ids.map(id=>"'"+id+"'").join(',')})`);
}
