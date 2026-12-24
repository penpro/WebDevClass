-- When an invitation to a locked preview page was last emailed from the
-- Admin Portal. NULL means the link was never sent from here (it may have
-- been copied and sent by hand). Safe to re-run.

USE hello_app;

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = 'hello_app' AND TABLE_NAME = 'preview_invites'
     AND COLUMN_NAME = 'emailed_at'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE preview_invites ADD COLUMN emailed_at DATETIME NULL AFTER created_at',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
