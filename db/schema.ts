import { sqliteTable, text, real, primaryKey, uniqueIndex } from 'drizzle-orm/sqlite-core';
export const novels = sqliteTable('novels', { id: text('id').primaryKey(), data: text('data').notNull() });
export const chapters = sqliteTable('chapters', {
  id: text('id').primaryKey(), novelId: text('novel_id').notNull().references(() => novels.id, { onDelete: 'cascade' }),
  data: text('data').notNull(), audioKey: text('audio_key').notNull(),
});
export const progress = sqliteTable('progress', {
  listener: text('listener').notNull(), chapterId: text('chapter_id').notNull().references(() => chapters.id, { onDelete: 'cascade' }),
  position: real('position').notNull(), updatedAt: text('updated_at').notNull(),
}, table => [primaryKey({ columns: [table.listener, table.chapterId] })]);
export const library = sqliteTable('library', {
  listener: text('listener').notNull(), novelId: text('novel_id').notNull().references(() => novels.id, { onDelete: 'cascade' }), kind: text('kind').notNull(),
}, table => [primaryKey({ columns: [table.listener, table.novelId, table.kind] })]);

export const collections = sqliteTable('collections', {
  id: text('id').primaryKey(),
  listener: text('listener').notNull(),
  name: text('name').notNull(),
  nameKey: text('name_key').notNull(),
  createdAt: text('created_at').notNull(),
}, table => [uniqueIndex('collections_listener_name').on(table.listener, table.nameKey)]);
export const collectionItems = sqliteTable('collection_items', {
  collectionId: text('collection_id').notNull().references(() => collections.id, { onDelete: 'cascade' }),
  novelId: text('novel_id').notNull().references(() => novels.id, { onDelete: 'cascade' }),
}, table => [primaryKey({ columns: [table.collectionId, table.novelId] })]);