ALTER TABLE novels ADD COLUMN name TEXT GENERATED ALWAYS AS (json_extract(data, '$.title')) VIRTUAL;
