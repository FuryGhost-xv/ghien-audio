import { sql } from 'drizzle-orm';
import { sqliteTable, text, integer, real, index, primaryKey, uniqueIndex, check, type AnySQLiteColumn } from 'drizzle-orm/sqlite-core';
export const novels = sqliteTable('novels', { id: text('id').primaryKey(), data: text('data').notNull(), name: text('name').generatedAlwaysAs(() => sql`json_extract(data, '$.title')`, { mode: 'virtual' }),status:integer('status').notNull().default(1),adminOverrides:text('admin_overrides').notNull().default('{}'),revision:integer('revision').notNull().default(0),
  ownerId: text('owner_id').references((): AnySQLiteColumn => users.id, { onDelete: 'set null' }),
  deletedAt: text('deleted_at'),
}, table => [index('novels_owner').on(table.ownerId).where(sql`${table.ownerId} IS NOT NULL`)]);
export const chapters = sqliteTable('chapters', {
  id: text('id').primaryKey(), novelId: text('novel_id').notNull().references(() => novels.id, { onDelete: 'cascade' }),
  data: text('data').notNull(), audioKey: text('audio_key').notNull(),
  managedBy: text('managed_by').notNull().default('publisher'), revision: integer('revision').notNull().default(0),
}, table => [uniqueIndex('chapters_novel_number').on(table.novelId, sql`json_extract(${table.data}, '$.number')`)]);

export const collections = sqliteTable('collections', {
  id: text('id').primaryKey(),
  listener: text('listener').notNull(),
  name: text('name').notNull(),
  nameKey: text('name_key').notNull(),
  createdAt: text('created_at').notNull(),
}, table => [uniqueIndex('collections_listener_name').on(table.listener, table.nameKey)]);
export const users = sqliteTable('users', {
 id: text('id').primaryKey(), email: text('email').notNull(), name: text('name').notNull(),
 avatarKey:text('avatar_key'),bannerKey:text('banner_key'),bio:text('bio').notNull().default(''),
 memberBadge:text('member_badge').notNull().default('newbie'),role:text('role').notNull().default('LISTENER'),passwordHash: text('password_hash').notNull(), createdAt: text('created_at').notNull(),
}, table => [uniqueIndex('users_email').on(table.email)]);
export const novelRatings = sqliteTable('novel_ratings', {
  novelId: text('novel_id').notNull().references(() => novels.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  score: integer('score').notNull(),
}, table => [
  primaryKey({ columns: [table.novelId, table.userId] }),
  check('novel_ratings_score', sql`typeof(${table.score}) = 'integer' AND ${table.score} BETWEEN 1 AND 5`),
  index('novel_ratings_user').on(table.userId),
]);

export const siteSettings=sqliteTable('site_settings',{
 key:text('key').primaryKey(),value:text('value').notNull(),revision:integer('revision').notNull().default(1),updatedAt:text('updated_at').notNull(),
});
export const adminAudit=sqliteTable('admin_audit',{
 id:text('id').primaryKey(),actor:text('actor').notNull(),action:text('action').notNull(),target:text('target').notNull(),details:text('details').notNull(),createdAt:text('created_at').notNull(),
 actorName:text('actor_name'),ipAddress:text('ip_address'),
},table=>[index('admin_audit_time').on(table.createdAt)]);


export const comments=sqliteTable('comments',{
 id:text('id').primaryKey(),novelId:text('novel_id').references(()=>novels.id,{onDelete:'cascade'}),userId:text('user_id').references(()=>users.id,{onDelete:'cascade'}),
 parentId:text('parent_id').references(():AnySQLiteColumn=>comments.id,{onDelete:'cascade'}),
 comment:text('comment').notNull(),createdAt:text('created_at').notNull(),updatedAt:text('updated_at').notNull(),deletedAt:text('deleted_at'),deletedBy:text('deleted_by'),
},table=>[index('comments_novel_time').on(table.novelId,table.createdAt),index('comments_user_time').on(table.userId,table.createdAt),index('comments_parent_time').on(table.parentId,table.createdAt)]);

// Compact storage: typed authentication state, library items and completed chapters.
export const authState = sqliteTable('auth_state', {
 kind:text('kind').notNull(),key:text('key').notNull(),userId:text('user_id').references(()=>users.id,{onDelete:'cascade'}),
 expiresAt:text('expires_at').notNull(),createdAt:text('created_at'),count:integer('count'),
},table=>[
 primaryKey({columns:[table.kind,table.key]}),index('auth_state_expiry').on(table.expiresAt),index('auth_state_user').on(table.kind,table.userId),
 check('auth_state_shape',sql`(${table.kind} IN ('SESSION','RESET') AND ${table.userId} IS NOT NULL AND ${table.count} IS NULL) OR (${table.kind}='LIMIT' AND ${table.userId} IS NULL AND ${table.count}>=1)`),
]);
export const collectionItems = sqliteTable('collection_items', {
 id:text('id').primaryKey(),listener:text('listener').notNull(),novelId:text('novel_id').notNull().references(()=>novels.id,{onDelete:'cascade'}),
 kind:text('kind').notNull(),collectionId:text('collection_id').references(()=>collections.id,{onDelete:'cascade'}),
},table=>[
 uniqueIndex('reader_items_library').on(table.listener,table.novelId,table.kind).where(sql`${table.collectionId} IS NULL`),
 uniqueIndex('reader_items_collection').on(table.collectionId,table.novelId).where(sql`${table.collectionId} IS NOT NULL`),
 index('reader_items_owner').on(table.listener,table.kind),
 check('reader_items_shape',sql`(${table.kind} IN ('follow','favorite') AND ${table.collectionId} IS NULL) OR (${table.kind}='collection' AND ${table.collectionId} IS NOT NULL)`),
]);
// One row is both the user report and the admin inbox entry: no duplicate notifications.
export const chapterReports = sqliteTable('chapter_reports', {
 chapterId:text('chapter_id').notNull().references(()=>chapters.id,{onDelete:'cascade'}),
 slot:integer('slot').notNull(),reporterId:text('reporter_id').references(()=>users.id,{onDelete:'set null'}),
 reason:text('reason').notNull(),details:text('details').notNull().default(''),
 createdAt:text('created_at').notNull(),resolvedAt:text('resolved_at'),
},table=>[
 primaryKey({columns:[table.chapterId,table.slot]}),
 check('chapter_reports_slot',sql`typeof(${table.slot})='integer' AND ${table.slot} BETWEEN 1 AND 3`),
 check('chapter_reports_reason',sql`${table.reason} IN ('NO_SOUND','WRONG_AUDIO','CUT_AUDIO','VOICE','OTHER')`),
 check('chapter_reports_details',sql`length(${table.details})<=500`),
 index('chapter_reports_pending_time').on(table.createdAt).where(sql`${table.resolvedAt} IS NULL`),
]);
export const listeningCompletions = sqliteTable('listening_completions', {
 listener:text('listener').notNull(),chapterId:text('chapter_id').notNull().references(()=>chapters.id,{onDelete:'cascade'}),completedAt:text('completed_at').notNull(),
  playbackId:text('playback_id').notNull().default(''),
},table=>[primaryKey({columns:[table.listener,table.chapterId,table.playbackId]}),index('completions_chapter_time').on(table.chapterId,table.completedAt),index('completions_listener_time').on(table.listener,table.completedAt),uniqueIndex('completion_playback').on(table.playbackId).where(sql`${table.playbackId} <> ''`)]);

export const listeningProgress = sqliteTable('listening_progress', {
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  chapterId: text('chapter_id').notNull().references(() => chapters.id, { onDelete: 'cascade' }),
  audioKey: text('audio_key').notNull(),
  positionSeconds: real('position_seconds').notNull(),
  durationSeconds: real('duration_seconds').notNull(),
  updatedAt: text('updated_at').notNull(),
  listeningRun: text('listening_run'),
}, table => [
  primaryKey({ columns: [table.userId, table.chapterId] }),
  index('listening_progress_recent').on(table.userId, sql`${table.updatedAt} DESC`, table.chapterId),
  index('listening_progress_chapter').on(table.chapterId),
]);

export const productionProjects = sqliteTable('production_projects', {
 id:text('id').primaryKey(),novelId:text('novel_id').notNull().references(()=>novels.id,{onDelete:'cascade'}),chapterId:text('chapter_id').notNull().unique(),
 chapterNumber:integer('chapter_number').notNull(),title:text('title').notNull(),sourceLanguage:text('source_language').notNull(),sourceText:text('source_text').notNull(),translatedText:text('translated_text').notNull().default(''),
 voice:text('voice').notNull().default('cosyvoice'),voiceInstructions:text('voice_instructions').notNull().default(''),status:text('status').notNull().default('DRAFT'),audioKey:text('audio_key').notNull().default(''),durationSeconds:integer('duration_seconds').notNull().default(0),
 createdBy:text('created_by').notNull().references(()=>users.id,{onDelete:'restrict'}),lastError:text('last_error').notNull().default(''),createdAt:text('created_at').notNull(),updatedAt:text('updated_at').notNull(),
},table=>[
 index('production_projects_updated').on(table.updatedAt),uniqueIndex('production_project_chapter_number').on(table.novelId,table.chapterNumber),
 check('production_project_status',sql`${table.status} IN ('DRAFT','TRANSLATING','TRANSLATED','VOICING','AUDIO_READY','PUBLISHED','FAILED')`),
 check('production_project_chapter_bounds',sql`typeof(${table.chapterNumber})='integer' AND ${table.chapterNumber} BETWEEN 0 AND 1000000`),
 check('production_project_duration',sql`typeof(${table.durationSeconds})='integer' AND ${table.durationSeconds}>=0`),
]);
export const productionChunks = sqliteTable('production_chunks', {
 projectId:text('project_id').notNull().references(()=>productionProjects.id,{onDelete:'cascade'}),position:integer('position').notNull(),sourceText:text('source_text').notNull(),translatedText:text('translated_text').notNull().default(''),status:text('status').notNull().default('PENDING'),attempts:integer('attempts').notNull().default(0),
},table=>[primaryKey({columns:[table.projectId,table.position]}),check('production_chunk_status',sql`${table.status} IN ('PENDING','DONE')`),check('production_chunk_attempts',sql`typeof(${table.attempts})='integer' AND ${table.attempts} BETWEEN 0 AND 3`)]);
export const productionAudioParts = sqliteTable('production_audio_parts', {
 projectId:text('project_id').notNull().references(()=>productionProjects.id,{onDelete:'cascade'}),position:integer('position').notNull(),text:text('text').notNull(),audioKey:text('audio_key').notNull().default(''),byteCount:integer('byte_count').notNull().default(0),status:text('status').notNull().default('PENDING'),attempts:integer('attempts').notNull().default(0),
},table=>[primaryKey({columns:[table.projectId,table.position]}),check('production_audio_status',sql`${table.status} IN ('PENDING','DONE')`),check('production_audio_attempts',sql`typeof(${table.attempts})='integer' AND ${table.attempts} BETWEEN 0 AND 3`)]);
