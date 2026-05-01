CREATE TABLE IF NOT EXISTS dhammapada_user_activity (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  post_id BIGINT UNSIGNED NULL,
  activity_type ENUM('read', 'comment', 'reflection') NOT NULL,
  activity_date DATE NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_dhammapada_user_activity_user_type_date (user_id, activity_type, activity_date),
  KEY idx_dhammapada_user_activity_user_date (user_id, activity_date),
  CONSTRAINT fk_dhammapada_user_activity_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_dhammapada_user_activity_post
    FOREIGN KEY (post_id) REFERENCES dhammapada_posts(id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS dhammapada_user_stats (
  user_id BIGINT UNSIGNED NOT NULL,
  current_reading_streak INT NOT NULL DEFAULT 0,
  longest_reading_streak INT NOT NULL DEFAULT 0,
  current_reflection_streak INT NOT NULL DEFAULT 0,
  longest_reflection_streak INT NOT NULL DEFAULT 0,
  total_comments INT NOT NULL DEFAULT 0,
  total_reflections INT NOT NULL DEFAULT 0,
  total_active_days INT NOT NULL DEFAULT 0,
  last_read_at DATETIME NULL,
  last_comment_at DATETIME NULL,
  last_reflection_at DATETIME NULL,
  last_activity_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_dhammapada_user_stats_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS dhammapada_badges (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(64) NOT NULL,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(255) NOT NULL,
  icon VARCHAR(64) NULL,
  category VARCHAR(64) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_dhammapada_badges_code (code)
);

CREATE TABLE IF NOT EXISTS dhammapada_user_badges (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  badge_id BIGINT UNSIGNED NOT NULL,
  awarded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  context_value VARCHAR(255) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_dhammapada_user_badges_user_badge (user_id, badge_id),
  KEY idx_dhammapada_user_badges_user_awarded (user_id, awarded_at),
  CONSTRAINT fk_dhammapada_user_badges_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_dhammapada_user_badges_badge
    FOREIGN KEY (badge_id) REFERENCES dhammapada_badges(id)
    ON DELETE CASCADE
);

INSERT INTO dhammapada_badges (code, name, description, icon, category)
VALUES
  ('FIRST_COMMENT', 'Komentar Pertama', 'Berhasil menulis komentar pertama pada post Dhammapada.', 'message-circle', 'engagement'),
  ('FIRST_REFLECTION', 'Refleksi Pertama', 'Berhasil menulis refleksi pertama pada post Dhammapada.', 'square-pen', 'engagement'),
  ('ANONYMOUS_REFLECTION', 'Suara Hening', 'Berhasil membagikan refleksi publik secara anonim.', 'sparkles', 'reflection'),
  ('STREAK_3', 'Tiga Hari Berturut', 'Menjaga streak Dhammapada selama 3 hari.', 'flame', 'streak'),
  ('STREAK_7', 'Tujuh Hari Berturut', 'Menjaga streak Dhammapada selama 7 hari.', 'award', 'streak')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  description = VALUES(description),
  icon = VALUES(icon),
  category = VALUES(category);
