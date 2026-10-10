ALTER TABLE `comments` ADD `parent_id` text REFERENCES comments(id) ON DELETE CASCADE;--> statement-breakpoint
CREATE INDEX `comments_parent_time` ON `comments` (`parent_id`,`created_at`);