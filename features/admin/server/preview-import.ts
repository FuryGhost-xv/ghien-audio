import { previewNovels, replacedPreviewIds } from '../data/preview-novels';

export async function importPreviewNovels(db: D1Database, actor: string) {
  const previous = await db.batch(replacedPreviewIds.map(id => db.prepare('SELECT id,visible FROM novels WHERE id=?').bind(id)));
  const before = previous.flatMap(result => result.results);
  const now = new Date().toISOString();
  const result = await db.batch([
    db.prepare("INSERT OR IGNORE INTO site_settings(key,value,revision,updated_at) VALUES('preview_20261013_backup',?,1,?)").bind(JSON.stringify({before,ids:previewNovels.map(n => n.id)}),now),
    ...previewNovels.map(n => db.prepare('INSERT OR IGNORE INTO novels(id,data) VALUES(?,?)').bind(n.id,JSON.stringify(n))),
    ...previewNovels.map(n => db.prepare('UPDATE novels SET visible=1,revision=revision+1 WHERE id=? AND visible=0').bind(n.id)),
    ...replacedPreviewIds.map(id => db.prepare('UPDATE novels SET visible=0,revision=revision+1 WHERE id=? AND visible=1').bind(id)),
    db.prepare('INSERT INTO admin_audit(id,actor,action,target,details,created_at) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(),actor,'preview.import','preview_20261013',JSON.stringify({before,ids:previewNovels.map(n => n.id)}),now),
  ]);
  const inserted = result.slice(1,1+previewNovels.length).reduce((count,row) => count+(row.meta.changes||0),0);
  return { inserted, message: inserted ? `Đã thêm ${inserted} truyện xem trước và ẩn ba truyện cũ. Chưa có nội dung audio.` : 'Đã hiển thị bộ truyện xem trước.' };
}

export async function restorePreviewNovels(db: D1Database, actor: string) {
  const row = await db.prepare("SELECT value FROM site_settings WHERE key='preview_20261013_backup'").first<{value:string}>();
  if (!row) return {message:'Chưa có bộ truyện xem trước cần hoàn tác.'};
  const backup = JSON.parse(row.value) as {before:{id:string;visible:number}[]};
  await db.batch([
    ...previewNovels.map(n => db.prepare('UPDATE novels SET visible=0,revision=revision+1 WHERE id=? AND visible=1').bind(n.id)),
    ...backup.before.map(n => db.prepare('UPDATE novels SET visible=?,revision=revision+1 WHERE id=? AND visible<>?').bind(n.visible,n.id,n.visible)),
    db.prepare('INSERT INTO admin_audit(id,actor,action,target,details,created_at) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(),actor,'preview.restore','preview_20261013','{}',new Date().toISOString()),
  ]);
  return {message:'Đã ẩn bộ truyện xem trước và khôi phục trạng thái ba truyện cũ.'};
}
