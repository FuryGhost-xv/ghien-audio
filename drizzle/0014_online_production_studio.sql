CREATE TABLE `production_projects` (
	`id` text PRIMARY KEY NOT NULL,
	`novel_id` text NOT NULL,
	`chapter_id` text NOT NULL,
	`chapter_number` integer NOT NULL,
	`title` text NOT NULL,
	`source_language` text NOT NULL,
	`source_text` text NOT NULL,
	`translated_text` text DEFAULT '' NOT NULL,
	`voice` text DEFAULT 'marin' NOT NULL,
	`voice_instructions` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'DRAFT' NOT NULL,
	`audio_key` text DEFAULT '' NOT NULL,
	`duration_seconds` integer DEFAULT 0 NOT NULL,
	`created_by` text NOT NULL,
	`last_error` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "production_project_status" CHECK(`status` IN ('DRAFT','TRANSLATING','TRANSLATED','VOICING','AUDIO_READY','PUBLISHED','FAILED')),
	CONSTRAINT "production_project_chapter_bounds" CHECK(typeof(`chapter_number`)='integer' AND `chapter_number` BETWEEN 0 AND 1000000),
	CONSTRAINT "production_project_duration" CHECK(typeof(`duration_seconds`)='integer' AND `duration_seconds`>=0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `production_projects_chapter_id` ON `production_projects` (`chapter_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `production_project_chapter_number` ON `production_projects` (`novel_id`,`chapter_number`);
--> statement-breakpoint
CREATE INDEX `production_projects_updated` ON `production_projects` (`updated_at`);
--> statement-breakpoint
CREATE TABLE `production_chunks` (
	`project_id` text NOT NULL,
	`position` integer NOT NULL,
	`source_text` text NOT NULL,
	`translated_text` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`project_id`,`position`),
	FOREIGN KEY (`project_id`) REFERENCES `production_projects`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "production_chunk_status" CHECK(`status` IN ('PENDING','DONE')),
	CONSTRAINT "production_chunk_attempts" CHECK(typeof(`attempts`)='integer' AND `attempts` BETWEEN 0 AND 3)
);
--> statement-breakpoint
CREATE TABLE `production_audio_parts` (
	`project_id` text NOT NULL,
	`position` integer NOT NULL,
	`text` text NOT NULL,
	`audio_key` text DEFAULT '' NOT NULL,
	`byte_count` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`project_id`,`position`),
	FOREIGN KEY (`project_id`) REFERENCES `production_projects`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "production_audio_status" CHECK(`status` IN ('PENDING','DONE')),
	CONSTRAINT "production_audio_attempts" CHECK(typeof(`attempts`)='integer' AND `attempts` BETWEEN 0 AND 3)
);
