CREATE TABLE novel_ratings (
  novel_id TEXT NOT NULL REFERENCES novels(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  score INTEGER NOT NULL CONSTRAINT novel_ratings_score CHECK (typeof(score) = 'integer' AND score BETWEEN 1 AND 5),
  PRIMARY KEY (novel_id, user_id)
);
--> statement-breakpoint
CREATE INDEX novel_ratings_user ON novel_ratings(user_id);
