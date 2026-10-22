CREATE TABLE `chapter_reports` (
	`chapter_id` text NOT NULL,
	`slot` integer NOT NULL,
	`reporter_id` text,
	`reason` text NOT NULL,
	`details` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`resolved_at` text,
	PRIMARY KEY(`chapter_id`, `slot`),
	FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`reporter_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "chapter_reports_slot" CHECK(typeof("chapter_reports"."slot")='integer' AND "chapter_reports"."slot" BETWEEN 1 AND 3),
	CONSTRAINT "chapter_reports_reason" CHECK("chapter_reports"."reason" IN ('NO_SOUND','WRONG_AUDIO','CUT_AUDIO','VOICE','OTHER')),
	CONSTRAINT "chapter_reports_details" CHECK(length("chapter_reports"."details")<=500)
);
--> statement-breakpoint
CREATE INDEX `chapter_reports_pending_time` ON `chapter_reports` (`created_at`) WHERE "chapter_reports"."resolved_at" IS NULL;