-- Shared files. The super_admin uploads any file through the Admin Portal
-- "Files" console and gets an unguessable link, /files/<token>, to send to
-- people. `locked = 1` turns the link off for everyone except a super_admin
-- (it 404s, same as a token that never existed).
--
-- Only metadata lives in MySQL; the bytes live on disk under FILES_ROOT
-- (outside the deploy-replaced web root). See backend/files.js.

CREATE TABLE IF NOT EXISTS shared_files (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  token VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
  locked TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
