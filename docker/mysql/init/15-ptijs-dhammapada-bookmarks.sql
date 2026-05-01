CREATE TABLE IF NOT EXISTS dhammapada_bookmarks (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  verse_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_dhammapada_bookmarks_user_verse (user_id, verse_id),
  KEY idx_dhammapada_bookmarks_user_created (user_id, created_at),
  KEY idx_dhammapada_bookmarks_verse (verse_id),
  CONSTRAINT fk_dhammapada_bookmarks_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_dhammapada_bookmarks_verse
    FOREIGN KEY (verse_id) REFERENCES dhammapada_verses(id)
    ON DELETE CASCADE
);
