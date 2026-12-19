import { afterEach, beforeEach, expect, it } from 'vitest';
import { handleApiRequest } from '../../server/api';
import { createBucket, createDatabase, NOVEL, OTHER_NOVEL, CHAPTER, USER_A, USER_B, seedNovel, seedUser, seedChapter, signIn } from '../support/storage';
import { request, runtime } from '../support/runtime';

let store: ReturnType<typeof createDatabase>;
const ownFields = { title:'Tên mới',author:'Tác giả',alternativeTitle:null,description:'',genres:[],tags:[],status:'ONGOING' };
const change = { fields:ownFields,visible:true,revision:1 };
const send = (path: string, method = 'GET', data?: unknown) => handleApiRequest(request(path,method,data));

beforeEach(() => {
  store = createDatabase();
  Object.assign(runtime.env, { DB:store.db, BUCKET:createBucket().bucket });
  seedUser(store.sql,USER_A,'ADMIN');
  seedUser(store.sql,USER_B,'CONTRIBUTOR');
  seedNovel(store.sql);
  seedNovel(store.sql,OTHER_NOVEL);
  seedChapter(store.sql);
  store.sql.prepare("INSERT INTO admin_audit(id,actor,action,target,details,created_at) VALUES(?,?,'novel.create',?,'{}',?)")
    .run(crypto.randomUUID(),USER_B,OTHER_NOVEL,new Date().toISOString());
  signIn(store.sql,USER_B);
});
afterEach(() => store.close());

it('scopes the workspace to owned novels and rejects access across admin routes', async () => {
  const response = await send('admin/dashboard');
  expect(response.status).toBe(200);
  const dashboard = await response.json() as { novels: { id: string }[]; home: unknown; audit: unknown[] };
  expect(dashboard.novels.map(item => item.id)).toEqual([OTHER_NOVEL]);
  expect(dashboard.home).toBeNull();
  expect(dashboard.audit).toEqual([]);

  for (const path of ['admin/users','admin/contact','admin/chapter-reports','admin/production?id='+CHAPTER,'admin/production/'+CHAPTER+'/audio']) {
    expect((await send(path)).status).toBe(403);
  }
  for (const path of ['admin/novels/'+NOVEL+'/chapters','admin/novels/'+NOVEL+'/cover','admin/novels/'+NOVEL+'/background','admin/chapters/'+CHAPTER+'/audio']) {
    expect((await send(path)).status).toBe(404);
  }
  expect((await send('admin/novels/'+NOVEL,'POST',change)).status).toBe(404);
  expect((await send('admin/novels/'+NOVEL+'/chapters/'+CHAPTER+'/audio','PUT')).status).toBe(404);
  expect((await send('admin/novels/'+OTHER_NOVEL+'/trash','POST',{revision:1,deleted:true})).status).toBe(403);
  expect((await send('admin/novels/'+OTHER_NOVEL+'/chapters')).status).toBe(200);
  expect((await send('admin/novels/'+OTHER_NOVEL,'POST',change)).status).toBe(200);
  expect((await send('novels/'+NOVEL)).status).toBe(200);
});

it('creates a novel with the signed-in owner and opens the independent studio', async () => {
  const studio = await send('admin/production');
  expect(studio.status).toBe(200);
  expect(await studio.json()).toMatchObject({viewerId:USER_B,legacyProjects:[]});
  const created = await send('admin/novels','POST',{title:'Tiêu đề',author:'',sourceLanguage:'vi'});
  expect(created.status).toBe(200);
  const { novel } = await created.json() as { novel:{id:string} };
  expect(store.sql.prepare('SELECT owner_id,visible FROM novels WHERE id=?').get(novel.id)).toMatchObject({owner_id:USER_B,visible:0});
  expect((await send('admin/novels/'+novel.id+'/chapters','POST',{id:crypto.randomUUID(),number:1,title:'Bản nháp',published:false,revision:0})).status).toBe(200);
});

it('grants roles through the account manager, audits changes and protects the last administrator', async () => {
  signIn(store.sql,USER_A);
  const users = await send('admin/users?q=B%40EXAMPLE.INVALID');
  expect(await users.json()).toMatchObject({users:[{id:USER_B,email:'b@example.invalid',role:'CONTRIBUTOR'}],hasNext:false});
  const setRole = (id:string, expectedRole:string, role:string) => send('admin/users','POST',{id,expectedRole,role});
  expect((await setRole(USER_A,'ADMIN','LISTENER')).status).toBe(409);
  expect((await setRole(USER_B,'LISTENER','ADMIN')).status).toBe(409);
  expect((await setRole(USER_B,'CONTRIBUTOR','LISTENER')).status).toBe(200);
  expect(store.sql.prepare("SELECT actor,target FROM admin_audit WHERE action='admin.role'").get()).toMatchObject({actor:USER_A,target:USER_B});
  signIn(store.sql,USER_B);
  expect((await send('admin/production')).status).toBe(403);
  expect((await send('admin/dashboard')).status).toBe(403);
});

it('lets the admin edit other owners’ novels and restore a trashed novel as hidden', async () => {
  signIn(store.sql,USER_A);
  expect((await send('admin/novels/'+OTHER_NOVEL,'POST',change)).status).toBe(200);
  const path = 'admin/novels/'+NOVEL+'/trash';
  expect((await send(path,'POST',{revision:1,deleted:true})).status).toBe(200);
  expect((await send('novels/'+NOVEL)).status).toBe(404);
  expect((await send('admin/novels/'+NOVEL+'/chapters')).status).toBe(404);
  expect(store.sql.prepare('SELECT id FROM chapters WHERE id=?').get(CHAPTER)?.id).toBe(CHAPTER);
  expect((await send(path,'POST',{revision:2,deleted:false})).status).toBe(200);
  expect(store.sql.prepare('SELECT visible,deleted_at FROM novels WHERE id=?').get(NOVEL)).toMatchObject({visible:0,deleted_at:null});
});
