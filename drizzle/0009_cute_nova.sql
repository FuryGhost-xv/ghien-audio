CREATE TABLE `auth_state` (
	`kind` text NOT NULL,
	`key` text NOT NULL,
	`user_id` text,
	`expires_at` text NOT NULL,
	`created_at` text,
	`count` integer,
	PRIMARY KEY(`kind`, `key`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "auth_state_shape" CHECK(("auth_state"."kind" IN ('SESSION','RESET') AND "auth_state"."user_id" IS NOT NULL AND "auth_state"."count" IS NULL) OR ("auth_state"."kind"='LIMIT' AND "auth_state"."user_id" IS NULL AND "auth_state"."count">=1))
);
--> statement-breakpoint
CREATE INDEX `auth_state_expiry` ON `auth_state` (`expires_at`);--> statement-breakpoint
CREATE INDEX `auth_state_user` ON `auth_state` (`kind`,`user_id`);--> statement-breakpoint
CREATE TABLE `listening_completions` (
	`listener` text NOT NULL,
	`chapter_id` text NOT NULL,
	`completed_at` text NOT NULL,
	PRIMARY KEY(`listener`, `chapter_id`),
	FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `completions_chapter_time` ON `listening_completions` (`chapter_id`,`completed_at`);--> statement-breakpoint
CREATE INDEX `completions_listener_time` ON `listening_completions` (`listener`,`completed_at`);--> statement-breakpoint
CREATE TABLE `reader_items` (
	`id` text PRIMARY KEY NOT NULL,
	`listener` text NOT NULL,
	`novel_id` text NOT NULL,
	`kind` text NOT NULL,
	`collection_id` text,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`collection_id`) REFERENCES `collections`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "reader_items_shape" CHECK(("reader_items"."kind" IN ('follow','favorite') AND "reader_items"."collection_id" IS NULL) OR ("reader_items"."kind"='collection' AND "reader_items"."collection_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reader_items_library` ON `reader_items` (`listener`,`novel_id`,`kind`) WHERE "reader_items"."collection_id" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `reader_items_collection` ON `reader_items` (`collection_id`,`novel_id`) WHERE "reader_items"."collection_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `reader_items_owner` ON `reader_items` (`listener`,`kind`);