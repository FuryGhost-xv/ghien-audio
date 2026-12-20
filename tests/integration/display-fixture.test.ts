import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { refreshNovelAudio } from '../../features/admin/server/admin-chapters';
import { readNovelDetail } from '../../features/novels/server/read-model';
import { hasNovelAudio } from '../../features/novels/domain/novel-status';
import { readFollows } from '../../features/library/server/follows';
import { createDatabase, seedNovel, seedChapter, seedUser, USER_A, NOVEL } from '../support/storage';
let store:ReturnType<typeof createDatabase>;
beforeEach(()=>{store=createDatabase();seedNovel(store.sql);seedUser(store.sql);});afterEach(()=>store.close());
describe('Persisted empty chapters and follower baseline',()=>{
 it('shows upcoming chapters without playable URLs and keeps draft chapters private',async()=>{
  seedChapter(store.sql,undefined,NOVEL,'UPCOMING','');seedChapter(store.sql,'20000000-0000-4000-8000-000000000003',NOVEL,'DRAFT','',2);
  await refreshNovelAudio(store.db,NOVEL).run();const detail=await readNovelDetail(store.db,NOVEL);
  expect(detail.chapters).toHaveLength(1);expect(detail.chapters[0].audioUrl).toBe(null);
  expect(detail.novel).toMatchObject({chapterCount:1,audioChapterCount:0});expect(hasNovelAudio(detail.novel)).toBe(false);
 });
 it('adds real unique follows to the stored baseline without inventing accounts',async()=>{
  store.sql.prepare("UPDATE novels SET data=json_set(data,'$.testFollowerOffset',400000) WHERE id=?").run(NOVEL);
  expect((await readFollows(store.db,null,NOVEL))[0].followers).toBe(400000);
  store.sql.prepare("INSERT INTO collection_items(id,listener,novel_id,kind) VALUES('real',?,?,'follow')").run('account:'+USER_A,NOVEL);
  expect((await readFollows(store.db,'account:'+USER_A,NOVEL))[0]).toMatchObject({followers:400001,following:true});
  store.sql.prepare("DELETE FROM collection_items WHERE id='real'").run();expect((await readFollows(store.db,null,NOVEL))[0].followers).toBe(400000);
 });
});
