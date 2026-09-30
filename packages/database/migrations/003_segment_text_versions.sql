-- Bind segments to reviewed text; identical hashes remain reusable when a full
-- generation refreshes this binding after a new text approval.
ALTER TABLE audio_segments ADD COLUMN text_version_id uuid REFERENCES chapter_versions(id);
-- Leave pre-migration rows unbound: guessing their provenance would let stale
-- narration pass review. Queue full generation to validate/rebind hashes.
