-- The relationship toolbox (/toolbox/, backend/toolbox/). Self-contained:
-- these tables plus `users` are everything it stores, so it can move to its
-- own site later.
--
-- tb_profiles  a site account that has joined the toolbox. Nothing works until
--              verified_at is set: results are emailed to users.email, and
--              registration alone doesn't prove the address is theirs.
-- tb_links     two people. partner_id is NULL until the invitation is
--              accepted. Someone can have more than one link.
-- tb_answers   one submission. payload is AES-256-GCM ciphertext.
-- tb_shares    which links a submission was shared with. Deleting the link
--              or the answers takes the share with it.
--
-- Also: preview_responses.shared, set on the operator's own answers when they
-- let the people invited to that private page compare against them.
-- Safe to re-run.

USE hello_app;

CREATE TABLE IF NOT EXISTS tb_profiles (
  user_id      INT PRIMARY KEY,
  name         VARCHAR(40) NOT NULL,
  adult_at     DATETIME NOT NULL,
  verified_at  DATETIME NULL,
  code_hash    CHAR(64) NULL,
  code_expires DATETIME NULL,
  code_tries   TINYINT UNSIGNED NOT NULL DEFAULT 0,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT tb_profiles_user_fk
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tb_links (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  inviter_id  INT NOT NULL,
  partner_id  INT NULL,
  email       VARCHAR(255) NOT NULL,
  token       VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  emailed_at  DATETIME NULL,
  accepted_at DATETIME NULL,
  UNIQUE KEY tb_links_inviter_email (inviter_id, email),
  KEY tb_links_partner (partner_id),
  CONSTRAINT tb_links_inviter_fk
    FOREIGN KEY (inviter_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT tb_links_partner_fk
    FOREIGN KEY (partner_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tb_answers (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NOT NULL,
  tool       VARCHAR(40) CHARACTER SET ascii NOT NULL,
  form       VARCHAR(40) CHARACTER SET ascii NOT NULL,
  payload    MEDIUMTEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY tb_answers_user (user_id, tool, form),
  CONSTRAINT tb_answers_user_fk
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tb_shares (
  link_id   BIGINT UNSIGNED NOT NULL,
  answer_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (link_id, answer_id),
  CONSTRAINT tb_shares_link_fk
    FOREIGN KEY (link_id) REFERENCES tb_links (id) ON DELETE CASCADE,
  CONSTRAINT tb_shares_answer_fk
    FOREIGN KEY (answer_id) REFERENCES tb_answers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = 'hello_app' AND TABLE_NAME = 'preview_responses'
     AND COLUMN_NAME = 'shared'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE preview_responses ADD COLUMN shared TINYINT(1) NOT NULL DEFAULT 0 AFTER payload',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
