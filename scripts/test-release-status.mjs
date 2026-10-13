import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { hasNovelAudio, novelStatusLabel } from '../features/novels/domain/novel-status.ts';
const base='http://127.0.0.1:3011';
const fixture=JSON.parse(readFileSync('outputs/admin-ui-test.json','utf8'));
const jar=new Map();
async function request(path,body,status=200,authenticated=true,origin=base){
 const response=await fetch(base+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{Origin:origin,Cookie:authenticated?[...jar].map(([k,v])=>k+'='+v).join('; '):'','Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 for(const value of response.headers.getSetCookie()){const pair=value.split(';')[0],pos=pair.indexOf('=');jar.set(pair.slice(0,pos),pair.slice(pos+1));}
 const data=await response.json();assert.equal(response.status,status,path);return data;
}
await request('auth/login',{email:fixture.email,password:fixture.password});
const before=await request('admin/dashboard');
const novel=before.novels.find(n=>n.isPreview&&n.visible);
assert.ok(novel);
const fields={title:novel.title,author:novel.author,alternativeTitle:novel.alternativeTitle??null,description:novel.description,genres:novel.genres,tags:novel.tags,status:novel.status};
const path='admin/novels/'+novel.id;
const payload={revision:novel.revision,visible:novel.visible,fields:{...fields,audioReleaseStatus:'UPDATING'}};
await request(path,payload,401,false);
await request(path,payload,403,true,'https://example.invalid');
await request(path,{...payload,fields:{...fields,audioReleaseStatus:'INVALID'}},400);
const saved=await request(path,payload);
assert.equal(saved.novel.audioReleaseStatus,'UPDATING');
assert.equal(novelStatusLabel(saved.novel),'Đang cập nhật');
assert.equal(hasNovelAudio(saved.novel),false);
const publicDetail=await request('novels/'+novel.id);
assert.equal(publicDetail.novel.audioReleaseStatus,'UPDATING');
assert.equal(publicDetail.chapters.length,0);
assert.equal(publicDetail.novel.chapterCount,0);
const catalog=await request('catalog');
assert.equal(catalog.novels.find(n=>n.id===novel.id).audioReleaseStatus,'UPDATING');
await request(path,payload,409);
const restored=await request(path,{...payload,revision:saved.novel.revision,fields:{...fields,audioReleaseStatus:novel.audioReleaseStatus??'UPCOMING'}});
assert.equal(novelStatusLabel(restored.novel),'Sắp ra mắt');
assert.deepEqual((await request('admin/dashboard')).home,before.home);
assert.equal(novelStatusLabel({...novel,chapterCount:1,status:'COMPLETED',audioReleaseStatus:'UPCOMING'}),'Trọn bộ');
assert.equal(hasNovelAudio({...novel,chapterCount:1}),true);
assert.equal(novelStatusLabel({chapterCount:0,status:'ONGOING'}),'Đang cập nhật');
console.log('PASS release statuses: admin-only, CSRF, validation, persistence, public catalog/detail, revision conflict, restore, home settings and zero audio retained, audio release transition.');
