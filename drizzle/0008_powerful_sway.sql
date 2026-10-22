ALTER TABLE `chapters` ADD `managed_by` text DEFAULT 'publisher' NOT NULL;--> statement-breakpoint
ALTER TABLE `chapters` ADD `revision` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `chapters_novel_number` ON `chapters` (`novel_id`,json_extract(`data`, '$.number'));
