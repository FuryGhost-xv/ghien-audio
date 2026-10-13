import { sql } from 'drizzle-orm';
import { sqliteTable, text, real, integer, index, primaryKey, uniqueIndex, check, type AnySQLiteColumn } from 'drizzle-orm/sqlite-core';
export const novels = sqliteTable('novels', { id: text('id').primaryKey(), data: text('data').notNull(),visible:integer('visible').notNull().default(1),adminOverrides:text('admin_overrides').notNull().default('{}'),revision:integer('revision').notNull().default(0) });
export const chapters = sqliteTable('chapters', {
  id: text('id').primaryKey(), novelId: text('novel_id').notNull().references(() => novels.id, { onDelete: 'cascade' }),
  data: text('data').notNull(), audioKey: text('audio_key').notNull(),
  managedBy: text('managed_by').notNull().default('publisher'), revision: integer('revision').notNull().default(0),
}, table => [uniqueIndex('chapters_novel_number').on(table.novelId, sql`json_extract(${table.data}, '$.number')`)]);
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
export const users = sqliteTable('users', {
 id: text('id').primaryKey(), email: text('email').notNull(), name: text('name').notNull(),
 avatarKey:text('avatar_key'),bannerKey:text('banner_key'),bio:text('bio').notNull().default(''),
 memberBadge:text('member_badge').notNull().default('newbie'),role:text('role').notNull().default('LISTENER'),passwordHash: text('password_hash').notNull(), createdAt: text('created_at').notNull(),
}, table => [uniqueIndex('users_email').on(table.email)]);
export const userSessions = sqliteTable('user_sessions', {
 tokenHash: text('token_hash').primaryKey(), userId: text('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}), expiresAt: text('expires_at').notNull(),
}, table => [index('sessions_user').on(table.userId),index('sessions_expiry').on(table.expiresAt)]);
export const authAttempts = sqliteTable('auth_attempts', {
 key:text('key').primaryKey(),count:integer('count').notNull(),expiresAt:text('expires_at').notNull(),
}, table => [index('auth_attempts_expiry').on(table.expiresAt)]);
export const siteSettings=sqliteTable('site_settings',{
 key:text('key').primaryKey(),value:text('value').notNull(),revision:integer('revision').notNull().default(1),updatedAt:text('updated_at').notNull(),
});
export const adminAudit=sqliteTable('admin_audit',{
 id:text('id').primaryKey(),actor:text('actor').notNull(),action:text('action').notNull(),target:text('target').notNull(),details:text('details').notNull(),createdAt:text('created_at').notNull(),
},table=>[index('admin_audit_time').on(table.createdAt)]);

export const passwordResetTokens=sqliteTable('password_reset_tokens',{
 tokenHash:text('token_hash').primaryKey(),userId:text('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),
 createdAt:text('created_at').notNull(),expiresAt:text('expires_at').notNull(),
},table=>[index('password_reset_user').on(table.userId),index('password_reset_expiry').on(table.expiresAt)]);

export const comments=sqliteTable('comments',{
 id:text('id').primaryKey(),novelId:text('novel_id').references(()=>novels.id,{onDelete:'cascade'}),userId:text('user_id').references(()=>users.id,{onDelete:'cascade'}),
 parentId:text('parent_id').references(():AnySQLiteColumn=>comments.id,{onDelete:'cascade'}),
 body:text('body').notNull(),createdAt:text('created_at').notNull(),updatedAt:text('updated_at').notNull(),deletedAt:text('deleted_at'),deletedBy:text('deleted_by'),
},table=>[index('comments_novel_time').on(table.novelId,table.createdAt),index('comments_user_time').on(table.userId,table.createdAt),index('comments_parent_time').on(table.parentId,table.createdAt)]);

// Legacy tables above stay during the copy stage and are retired after validation.
export const authState = sqliteTable('auth_state', {
 kind:text('kind').notNull(),key:text('key').notNull(),userId:text('user_id').references(()=>users.id,{onDelete:'cascade'}),
 expiresAt:text('expires_at').notNull(),createdAt:text('created_at'),count:integer('count'),
},table=>[
 primaryKey({columns:[table.kind,table.key]}),index('auth_state_expiry').on(table.expiresAt),index('auth_state_user').on(table.kind,table.userId),
 check('auth_state_shape',sql`(${table.kind} IN ('SESSION','RESET') AND ${table.userId} IS NOT NULL AND ${table.count} IS NULL) OR (${table.kind}='LIMIT' AND ${table.userId} IS NULL AND ${table.count}>=1)`),
]);
export const readerItems = sqliteTable('reader_items', {
 id:text('id').primaryKey(),listener:text('listener').notNull(),novelId:text('novel_id').notNull().references(()=>novels.id,{onDelete:'cascade'}),
 kind:text('kind').notNull(),collectionId:text('collection_id').references(()=>collections.id,{onDelete:'cascade'}),
},table=>[
 uniqueIndex('reader_items_library').on(table.listener,table.novelId,table.kind).where(sql`${table.collectionId} IS NULL`),
 uniqueIndex('reader_items_collection').on(table.collectionId,table.novelId).where(sql`${table.collectionId} IS NOT NULL`),
 index('reader_items_owner').on(table.listener,table.kind),
 check('reader_items_shape',sql`(${table.kind} IN ('follow','favorite') AND ${table.collectionId} IS NULL) OR (${table.kind}='collection' AND ${table.collectionId} IS NOT NULL)`),
]);
export const listeningCompletions = sqliteTable('listening_completions', {
 listener:text('listener').notNull(),chapterId:text('chapter_id').notNull().references(()=>chapters.id,{onDelete:'cascade'}),completedAt:text('completed_at').notNull(),
},table=>[primaryKey({columns:[table.listener,table.chapterId]}),index('completions_chapter_time').on(table.chapterId,table.completedAt),index('completions_listener_time').on(table.listener,table.completedAt)]);
