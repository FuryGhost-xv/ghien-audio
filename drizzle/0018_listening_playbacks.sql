CREATE TABLE listening_playbacks (
  listener TEXT NOT NULL,
  chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  completed_at TEXT NOT NULL,
  playback_id TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (listener, chapter_id, playback_id)
);
--> statement-breakpoint
INSERT INTO listening_playbacks(listener, chapter_id, completed_at)
SELECT listener, chapter_id, completed_at FROM listening_completions;
--> statement-breakpoint
DROP TABLE listening_completions;
--> statement-breakpoint
ALTER TABLE listening_playbacks RENAME TO listening_completions;
--> statement-breakpoint
CREATE INDEX completions_chapter_time ON listening_completions(chapter_id, completed_at);
--> statement-breakpoint
CREATE INDEX completions_listener_time ON listening_completions(listener, completed_at);
--> statement-breakpoint
CREATE UNIQUE INDEX completion_playback ON listening_completions(playback_id) WHERE playback_id <> '';
--> statement-breakpoint
UPDATE novels SET data=json_set(data,'$.listeningCount',(
  SELECT COUNT(*) FROM listening_completions p JOIN chapters c ON c.id=p.chapter_id
  WHERE c.novel_id=novels.id AND json_extract(c.data,'$.status')='PUBLISHED'
));
