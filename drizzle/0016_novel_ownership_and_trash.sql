ALTER TABLE novels ADD COLUMN owner_id TEXT REFERENCES users(id) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE novels ADD COLUMN deleted_at TEXT;
--> statement-breakpoint
CREATE INDEX novels_owner ON novels(owner_id) WHERE owner_id IS NOT NULL;
