USE `ptijs`;

SET @users_phone_index_exists := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'users'
    AND INDEX_NAME = 'uq_users_phone'
);
SET @users_phone_index_sql := IF(
  @users_phone_index_exists = 0,
  'ALTER TABLE `users` ADD UNIQUE KEY `uq_users_phone` (`phone`)',
  'SELECT 1'
);
PREPARE users_phone_index_stmt FROM @users_phone_index_sql;
EXECUTE users_phone_index_stmt;
DEALLOCATE PREPARE users_phone_index_stmt;

ALTER TABLE `attendance_sessions`
  ADD COLUMN IF NOT EXISTS `closed_by` BIGINT UNSIGNED NULL AFTER `closed_at`;

SET @attendance_sessions_closed_by_fk_exists := (
  SELECT COUNT(*)
  FROM information_schema.REFERENTIAL_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE()
    AND CONSTRAINT_NAME = 'fk_attendance_sessions_closed_by'
);
SET @attendance_sessions_closed_by_fk_sql := IF(
  @attendance_sessions_closed_by_fk_exists = 0,
  'ALTER TABLE `attendance_sessions` ADD CONSTRAINT `fk_attendance_sessions_closed_by` FOREIGN KEY (`closed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE',
  'SELECT 1'
);
PREPARE attendance_sessions_closed_by_fk_stmt FROM @attendance_sessions_closed_by_fk_sql;
EXECUTE attendance_sessions_closed_by_fk_stmt;
DEALLOCATE PREPARE attendance_sessions_closed_by_fk_stmt;

CREATE TABLE IF NOT EXISTS `app_settings` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `setting_key` VARCHAR(120) NOT NULL,
  `setting_value` VARCHAR(255) NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_app_settings_key` (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `app_settings` (`setting_key`, `setting_value`)
VALUES
  ('life_point_enabled', '1'),
  ('late_streak_mode', 'stuck')
ON DUPLICATE KEY UPDATE `setting_value` = VALUES(`setting_value`);
