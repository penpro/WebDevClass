-- Account-locked preview pages, and answers saved from them.
--
-- A locked page (preview_pages.locked = 1) opens for a super_admin and for
-- the accounts invited here. An invite names an email and carries a secret
-- token; it is bound to an account (user_id) the first time someone opens the
-- invite link while signed in with that email. Registration does not verify
-- email addresses, so the email alone never grants access.
--
-- preview_responses holds what an invited account submits from a page.
-- payload is AES-256-GCM ciphertext (see backend/previewAccess.js), so the
-- nightly SQL dump does not contain readable answers.

USE hello_app;

CREATE TABLE IF NOT EXISTS preview_invites (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  page_id     BIGINT UNSIGNED NOT NULL,
  email       VARCHAR(255) NOT NULL,
  token       VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  user_id     INT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  claimed_at  DATETIME NULL,
  UNIQUE KEY preview_invites_page_email (page_id, email),
  CONSTRAINT preview_invites_page_fk
    FOREIGN KEY (page_id) REFERENCES preview_pages (id) ON DELETE CASCADE,
  CONSTRAINT preview_invites_user_fk
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS preview_responses (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  page_id     BIGINT UNSIGNED NOT NULL,
  user_id     INT NOT NULL,
  payload     MEDIUMTEXT NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY preview_responses_page_user (page_id, user_id),
  CONSTRAINT preview_responses_page_fk
    FOREIGN KEY (page_id) REFERENCES preview_pages (id) ON DELETE CASCADE,
  CONSTRAINT preview_responses_user_fk
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
