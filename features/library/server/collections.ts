import { z } from 'zod';
const id=z.string().uuid();
const name=z.string().trim().min(1,'Nhập tên danh sách.').max(70,'Tên danh sách tối đa 70 ký tự.').transform(v=>v.normalize('NFC').replace(/\s+/g,' '));
const inputSchema=z.discriminatedUnion('action',[
 z.object({action:z.literal('create'),name,novelId:id.optional()}),z.object({action:z.literal('rename'),id,name}),z.object({action:z.literal('delete'),id}),
 z.object({action:z.literal('membership'),id,novelId:id,active:z.boolean()}),z.object({action:z.literal('items'),id,novelIds:z.array(id).max(200)}),
]);
export class CollectionError extends Error {constructor(message:string,readonly status=400){super(message);}}
export async function readCollections(db:D1Database,actor:string){
 const [lists, items] = await db.batch([
  db.prepare('SELECT id,name FROM collections WHERE listener=? ORDER BY created_at DESC,id').bind(actor),
  db.prepare("SELECT i.collection_id,n.data FROM collection_items i JOIN collections c ON c.id=i.collection_id JOIN novels n ON n.id=i.novel_id WHERE i.listener=? AND c.listener=? AND i.kind='collection' AND n.status=1 ORDER BY n.rowid DESC").bind(actor,actor),
 ]);
 const memberships = items.results as {collection_id:string;data:string}[];
 return {collections:(lists.results as {id:string;name:string}[]).map(list=>({...list,novels:memberships.filter(i=>i.collection_id===list.id).map(i=>JSON.parse(i.data))}))};
}
export async function writeCollection(db:D1Database,actor:string,raw:unknown){
 const parsed=inputSchema.safeParse(raw);if(!parsed.success)throw new CollectionError(parsed.error.issues[0]?.message||'Dữ liệu danh sách không hợp lệ.');
 const input=parsed.data;
 if(input.action!=='create'&&!await db.prepare('SELECT id FROM collections WHERE id=? AND listener=?').bind(input.id,actor).first())throw new CollectionError('Không tìm thấy danh sách của bạn.',404);
 if(input.action==='create'||input.action==='rename'){
  const key=input.name.toLocaleLowerCase('vi'),existing=await db.prepare('SELECT id FROM collections WHERE listener=? AND name_key=?').bind(actor,key).first<{id:string}>();
  if(existing&&(input.action==='create'||existing.id!==input.id))throw new CollectionError('Bạn đã có danh sách mang tên này.',409);
  if(input.action==='rename'){await db.prepare('UPDATE collections SET name=?,name_key=? WHERE id=? AND listener=?').bind(input.name,key,input.id,actor).run();return {id:input.id};}
  if(input.novelId&&!await db.prepare('SELECT id FROM novels WHERE id=? AND status=1').bind(input.novelId).first())throw new CollectionError('Truyện không còn được xuất bản.',404);
  const listId=crypto.randomUUID();
  const create=db.prepare('INSERT INTO collections(id,listener,name,name_key,created_at) SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM collections WHERE listener=?)<50').bind(listId,actor,input.name,key,new Date().toISOString(),actor);
  const result=await db.batch([create,...(input.novelId?[db.prepare("INSERT INTO collection_items(id,listener,novel_id,kind,collection_id) SELECT ?,listener,?,'collection',id FROM collections WHERE id=? AND listener=?").bind(crypto.randomUUID(),input.novelId,listId,actor)]:[])]);
  if(!result[0].meta.changes)throw new CollectionError('Bạn có thể tạo tối đa 50 danh sách.');return {id:listId};
 }
 if(input.action==='delete')await db.prepare('DELETE FROM collections WHERE id=? AND listener=?').bind(input.id,actor).run();
 else if(input.action==='items'){
  const ids=[...new Set(input.novelIds)];
  if (ids.length) {
   const found = await db.prepare('SELECT COUNT(*) AS total FROM novels WHERE status=1 AND id IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify(ids)).first<{total:number}>();
   if (found?.total !== ids.length) throw new CollectionError('Có truyện không còn được xuất bản. Hãy tải lại danh mục.',404);
  }
  const items = ids.map(novelId => ({id:crypto.randomUUID(),novelId}));
  await db.batch([
   db.prepare('DELETE FROM collection_items WHERE collection_id IN(SELECT id FROM collections WHERE id=? AND listener=?)').bind(input.id,actor),
   ...(items.length ? [db.prepare("INSERT INTO collection_items(id,listener,novel_id,kind,collection_id) SELECT json_extract(item.value,'$.id'),c.listener,json_extract(item.value,'$.novelId'),'collection',c.id FROM collections c,json_each(?) item WHERE c.id=? AND c.listener=?").bind(JSON.stringify(items),input.id,actor)] : []),
  ]);
 }else if(input.active){
  if(!await db.prepare('SELECT id FROM novels WHERE id=? AND status=1').bind(input.novelId).first())throw new CollectionError('Truyện không còn được xuất bản.',404);
  const result=await db.prepare("INSERT OR IGNORE INTO collection_items(id,listener,novel_id,kind,collection_id) SELECT ?,listener,?,'collection',id FROM collections WHERE id=? AND listener=? AND (SELECT COUNT(*) FROM collection_items WHERE collection_id=?)<200").bind(crypto.randomUUID(),input.novelId,input.id,actor,input.id).run();
  if(!result.meta.changes&&!await db.prepare('SELECT novel_id FROM collection_items WHERE collection_id=? AND novel_id=?').bind(input.id,input.novelId).first())throw new CollectionError('Mỗi danh sách chứa tối đa 200 truyện.');
 }else await db.prepare('DELETE FROM collection_items WHERE novel_id=? AND collection_id IN(SELECT id FROM collections WHERE id=? AND listener=?)').bind(input.novelId,input.id,actor).run();
 return {ok:true};
}
