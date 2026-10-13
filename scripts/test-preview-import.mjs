import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import { previewNovels, replacedPreviewIds } from '../features/admin/data/preview-novels.ts';
const base='http://127.0.0.1:3011';
const fixture=JSON.parse(readFileSync('outputs/admin-ui-test.json','utf8'));
const admin={jar:new Map()},reader={jar:new Map()},guest={jar:new Map()};
async function request(actor,path,body,status=200,origin=base){
 const response=await fetch(base+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{Origin:origin,Cookie:[...actor.jar].map(([k,v])=>k+'='+v).join('; '),'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 for(const value of response.headers.getSetCookie()){const pair=value.split(';')[0],pos=pair.indexOf('=');actor.jar.set(pair.slice(0,pos),pair.slice(pos+1));}
 const data=await response.json();assert.equal(response.status,status,path+' '+JSON.stringify(data));return data;
}
await request(admin,'auth/login',{email:fixture.email,password:fixture.password});
await request(reader,'auth/register',{name:'Người kiểm thử',email:'preview-'+randomUUID()+'@example.invalid',password:fixture.password});
await request(guest,'admin/preview-import',{action:'import'},401);
await request(reader,'admin/preview-import',{action:'import'},403);
await request(admin,'admin/preview-import',{action:'import'},403,'https://example.invalid');
await request(admin,'admin/preview-import',{action:'import',novels:[]},400);
const before=await request(admin,'admin/dashboard');
await request(admin,'admin/preview-import',{action:'import'});
const first=await request(admin,'admin/dashboard');
assert.equal(first.novels.filter(n=>n.isPreview&&n.visible).length,21);
assert.equal(new Set(previewNovels.map(n=>n.id)).size,21);
for(const item of previewNovels){const detail=await request(guest,'novels/'+item.id);assert.equal(detail.chapters.length,0);assert.equal(detail.novel.chapterCount,0);assert.ok(detail.novel.coverUrl.endsWith('.webp'));}
assert.ok(replacedPreviewIds.every(id=>!first.novels.find(n=>n.id===id)?.visible));
assert.deepEqual(first.home,before.home);
assert.equal((await request(admin,'admin/preview-import',{action:'import'})).inserted,0);
assert.equal((await request(admin,'admin/dashboard')).totals.total,first.totals.total);
await request(admin,'admin/preview-import',{action:'restore'});
const restored=await request(admin,'admin/dashboard');
assert.equal(restored.novels.filter(n=>n.isPreview&&n.visible).length,0);
for(const id of replacedPreviewIds){const original=before.novels.find(n=>n.id===id);if(original)assert.equal(restored.novels.find(n=>n.id===id).visible,original.visible);}
await request(admin,'admin/preview-import',{action:'import'});
assert.equal((await request(admin,'admin/dashboard')).novels.filter(n=>n.isPreview&&n.visible).length,21);
console.log('PASS preview import: admin access, CSRF, strict payload, 21 distinct stories, zero audio, no duplicates, original data retained, undo and re-import, home settings preserved.');
