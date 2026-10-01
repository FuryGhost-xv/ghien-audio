CREATE TABLE `chapters` (
	`id` text PRIMARY KEY NOT NULL,
	`novel_id` text NOT NULL,
	`data` text NOT NULL,
	`audio_key` text NOT NULL,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `library` (
	`listener` text NOT NULL,
	`novel_id` text NOT NULL,
	`kind` text NOT NULL,
	PRIMARY KEY(`listener`, `novel_id`, `kind`),
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `novels` (
	`id` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `progress` (
	`listener` text NOT NULL,
	`chapter_id` text NOT NULL,
	`position` real NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`listener`, `chapter_id`),
	FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON UPDATE no action ON DELETE cascade
);
