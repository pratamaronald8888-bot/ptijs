CREATE TABLE IF NOT EXISTS dhammapada_daily_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  date DATE NOT NULL,
  post_id BIGINT UNSIGNED NULL,
  status ENUM('ready', 'none') NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_dhammapada_daily_log_date_status (date, status),
  KEY idx_dhammapada_daily_log_post_id (post_id),
  CONSTRAINT fk_dhammapada_daily_log_post
    FOREIGN KEY (post_id) REFERENCES dhammapada_posts(id)
    ON DELETE SET NULL
);
