-- When a Story Time page was last read by someone other than the operator.
-- NULL means not yet. Set by backend/stories.js. Safe to re-run.

USE hello_app;

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = 'hello_app' AND TABLE_NAME = 'preview_pages'
     AND COLUMN_NAME = 'viewed_at'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE preview_pages ADD COLUMN viewed_at DATETIME NULL AFTER updated_at',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
