USE `ptijs`;

ALTER TABLE `attendance_records`
  ADD COLUMN IF NOT EXISTS `admin_override_type` ENUM('on_time', 'late') NULL AFTER `recorded_by`,
  ADD COLUMN IF NOT EXISTS `admin_override_by` BIGINT UNSIGNED NULL AFTER `admin_override_type`,
  ADD COLUMN IF NOT EXISTS `admin_override_at` DATETIME NULL AFTER `admin_override_by`;

SET @attendance_override_index_exists := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'attendance_records'
    AND INDEX_NAME = 'idx_attendance_records_admin_override_type'
);
SET @attendance_override_index_sql := IF(
  @attendance_override_index_exists = 0,
  'ALTER TABLE `attendance_records` ADD INDEX `idx_attendance_records_admin_override_type` (`admin_override_type`)',
  'SELECT 1'
);
PREPARE attendance_override_index_stmt FROM @attendance_override_index_sql;
EXECUTE attendance_override_index_stmt;
DEALLOCATE PREPARE attendance_override_index_stmt;

SET @attendance_override_fk_exists := (
  SELECT COUNT(*)
  FROM information_schema.REFERENTIAL_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE()
    AND CONSTRAINT_NAME = 'fk_attendance_records_admin_override_by'
);
SET @attendance_override_fk_sql := IF(
  @attendance_override_fk_exists = 0,
  'ALTER TABLE `attendance_records` ADD CONSTRAINT `fk_attendance_records_admin_override_by` FOREIGN KEY (`admin_override_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE',
  'SELECT 1'
);
PREPARE attendance_override_fk_stmt FROM @attendance_override_fk_sql;
EXECUTE attendance_override_fk_stmt;
DEALLOCATE PREPARE attendance_override_fk_stmt;

ALTER TABLE `sadhu_streaks`
  ADD COLUMN IF NOT EXISTS `life_points_balance` INT NOT NULL DEFAULT 0 AFTER `last_attendance_date`,
  ADD COLUMN IF NOT EXISTS `rewarded_sprout` TINYINT(1) NOT NULL DEFAULT 0 AFTER `life_points_balance`,
  ADD COLUMN IF NOT EXISTS `rewarded_tree` TINYINT(1) NOT NULL DEFAULT 0 AFTER `rewarded_sprout`,
  ADD COLUMN IF NOT EXISTS `rewarded_bodhi` TINYINT(1) NOT NULL DEFAULT 0 AFTER `rewarded_tree`;

CREATE TABLE IF NOT EXISTS `sadhu_life_point_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `type` ENUM('reward', 'use', 'burn') NOT NULL,
  `amount` INT NOT NULL,
  `session_id` BIGINT UNSIGNED NULL,
  `note` VARCHAR(255) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_sadhu_life_point_logs_user_created` (`user_id`, `created_at`),
  KEY `idx_sadhu_life_point_logs_session` (`session_id`),
  CONSTRAINT `fk_sadhu_life_point_logs_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_sadhu_life_point_logs_session`
    FOREIGN KEY (`session_id`) REFERENCES `attendance_sessions` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sadhu_life_point_usages` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `missed_session_id` BIGINT UNSIGNED NOT NULL,
  `streak_before_miss` INT NOT NULL DEFAULT 0,
  `status` ENUM('pending', 'used', 'declined', 'expired') NOT NULL DEFAULT 'pending',
  `is_used` TINYINT(1) NOT NULL DEFAULT 0,
  `used_at` DATETIME NULL,
  `decided_at` DATETIME NULL,
  `expires_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sadhu_life_point_usage_user_session` (`user_id`, `missed_session_id`),
  KEY `idx_sadhu_life_point_usage_user_status` (`user_id`, `status`),
  KEY `idx_sadhu_life_point_usage_session` (`missed_session_id`),
  CONSTRAINT `fk_sadhu_life_point_usage_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_sadhu_life_point_usage_session`
    FOREIGN KEY (`missed_session_id`) REFERENCES `attendance_sessions` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `app_settings` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `setting_key` VARCHAR(120) NOT NULL,
  `setting_value` VARCHAR(255) NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_app_settings_key` (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `app_settings` (`setting_key`, `setting_value`)
VALUES ('life_point_enabled', '1')
ON DUPLICATE KEY UPDATE `setting_value` = VALUES(`setting_value`);
