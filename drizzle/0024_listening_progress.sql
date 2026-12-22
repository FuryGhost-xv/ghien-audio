CREATE TABLE listening_progress (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  audio_key TEXT NOT NULL,
  position_seconds REAL NOT NULL,
  duration_seconds REAL NOT NULL,
  updated_at TEXT NOT NULL,
  listening_run TEXT,
  PRIMARY KEY (user_id, chapter_id)
);
--> statement-breakpoint
CREATE INDEX listening_progress_recent ON listening_progress (user_id, updated_at DESC, chapter_id);
--> statement-breakpoint
CREATE INDEX listening_progress_chapter ON listening_progress (chapter_id);
