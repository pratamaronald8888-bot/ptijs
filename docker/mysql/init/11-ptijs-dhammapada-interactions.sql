CREATE TABLE IF NOT EXISTS dhammapada_comments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  post_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  content TEXT NOT NULL,
  status ENUM('active', 'hidden', 'deleted') NOT NULL DEFAULT 'active',
  moderated_by BIGINT UNSIGNED NULL,
  moderated_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_dhammapada_comments_post_status_created (post_id, status, created_at),
  KEY idx_dhammapada_comments_user_created (user_id, created_at),
  CONSTRAINT fk_dhammapada_comments_post
    FOREIGN KEY (post_id) REFERENCES dhammapada_posts(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_dhammapada_comments_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_dhammapada_comments_moderated_by
    FOREIGN KEY (moderated_by) REFERENCES users(id)
    ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS dhammapada_reflections (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  post_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  content TEXT NOT NULL,
  is_public TINYINT(1) NOT NULL DEFAULT 1,
  is_anonymous TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('active', 'hidden', 'deleted') NOT NULL DEFAULT 'active',
  moderated_by BIGINT UNSIGNED NULL,
  moderated_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_dhammapada_reflections_post_public_status_created (post_id, is_public, status, created_at),
  KEY idx_dhammapada_reflections_user_created (user_id, created_at),
  CONSTRAINT fk_dhammapada_reflections_post
    FOREIGN KEY (post_id) REFERENCES dhammapada_posts(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_dhammapada_reflections_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_dhammapada_reflections_moderated_by
    FOREIGN KEY (moderated_by) REFERENCES users(id)
    ON DELETE SET NULL
);
