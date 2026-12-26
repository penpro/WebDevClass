-- Tags for pages made by the Story Time console (preview_pages.kind =
-- 'story'): a comma-separated list, already cleaned by backend/stories.js.
-- They drive the search on the all-stories page. Safe to re-run.

USE hello_app;

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = 'hello_app' AND TABLE_NAME = 'preview_pages'
     AND COLUMN_NAME = 'tags'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE preview_pages ADD COLUMN tags VARCHAR(500) NOT NULL DEFAULT '''' AFTER kind',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
