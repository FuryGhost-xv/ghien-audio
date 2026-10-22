import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
const base=process.env.TEST_SITE_URL || 'http://127.0.0.1:3010';
if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(base))throw new Error('This test only writes to a local Site.');
const a=randomBytes(32).toString('hex'), b=randomBytes(32).toString('hex');
const created=[];
async function request(actor,body,expected=200,origin=base,path='/api/collections'){
 const response=await fetch(base+path,{method:body?'POST':'GET',headers:{Cookie:`ghien_listener=${actor}`,Origin:origin,Connection:'close','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
 const text=await response.text();assert.equal(response.status,expected,text);return response.headers.get("content-type")?.includes("application/json")?JSON.parse(text):text;
}
try{
 const {novels}=await request(a,undefined,200,base,'/api/catalog');assert.ok(novels.length,'Need one published sample novel');const novelId=novels[0].id;
 const first=await request(a,{action:'create',name:' Kiểm thử  A ',novelId});created.push(first.id);
 await request(a,{action:'create',name:'kiểm thử a'},409);
 await request(a,{action:'create',name:'   '},400);

 const second=await request(a,{action:'create',name:'Kiểm thử B'});created.push(second.id);
 await request(a,{action:'membership',id:second.id,novelId,active:true});
 await request(a,{action:'membership',id:second.id,novelId,active:true});
 let saved=(await request(a)).collections;assert.equal(saved.length,2);assert.ok(saved.every(list=>list.novels.length===1));
 assert.equal((await request(b)).collections.length,0);
 for(const action of [{action:'rename',name:'Chiếm danh sách'},{action:'delete'},{action:'membership',novelId,active:false},{action:'items',novelIds:[]}])await request(b,{...action,id:first.id},404);
 await request(a,{action:'rename',id:first.id,name:'Nghe buổi tối'});
 await request(a,{action:'items',id:first.id,novelIds:[novelId,novelId]});
 await request(a,{action:'items',id:first.id,novelIds:[randomUUID()]},404);
 saved=(await request(a)).collections;assert.equal(saved.find(list=>list.id===first.id).novels.length,1);
 await request(a,{action:'membership',id:first.id,novelId,active:false});
 saved=(await request(a)).collections;assert.equal(saved.find(list=>list.id===first.id).novels.length,0);assert.equal(saved.find(list=>list.id===second.id).novels.length,1);
 await request(a,{action:'delete',id:first.id});
 assert.equal((await request(a)).collections.length,1);
 await request(a,{action:'items',id:second.id,novelIds:[]});assert.equal((await request(a)).collections[0].novels.length,0);
 // Wrangler's local preview proxy can restart after any 403; check it last.
 await request(a,{action:'create',name:'Sai nguồn'},403,'https://example.invalid');
 await request(a); // GET waits for the local proxy to become ready again.
 console.log('PASS: create, normalize/duplicate names, rename, memberships, atomic replacement, remove, delete, reload persistence, visitor isolation, ownership and CSRF.');
}finally{for(const id of created){await fetch(base+'/api/collections',{method:'POST',headers:{Cookie:`ghien_listener=${a}`,Origin:base,'Content-Type':'application/json'},body:JSON.stringify({action:'delete',id})});}}