-- PTIJS reconstructed schema
-- Source of truth: current backend controllers/services in backend/src
-- MySQL 8 compatible

CREATE DATABASE IF NOT EXISTS `ptijs`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `ptijs`;

SET NAMES utf8mb4;

-- Assumption:
-- `events.sort_order` is BIGINT instead of INT because the current code writes Date.now(),
-- which exceeds INT range.

CREATE TABLE IF NOT EXISTS `users` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `email` VARCHAR(255) NOT NULL,
  `username` VARCHAR(100) NULL,
  `password` VARCHAR(255) NOT NULL,
  `full_name` VARCHAR(255) NOT NULL,
  `phone` VARCHAR(30) NULL,
  `role` ENUM('admin', 'member') NOT NULL DEFAULT 'member',
  `status` ENUM('active', 'inactive', 'suspended') NOT NULL DEFAULT 'active',
  `is_donor` TINYINT(1) NOT NULL DEFAULT 0,
  `last_login_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  UNIQUE KEY `uq_users_username` (`username`),
  UNIQUE KEY `uq_users_phone` (`phone`),
  KEY `idx_users_role` (`role`),
  KEY `idx_users_status` (`status`),
  KEY `idx_users_is_donor` (`is_donor`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `member_profiles` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `member_code` VARCHAR(50) NOT NULL,
  `full_name` VARCHAR(255) NULL,
  `phone` VARCHAR(30) NULL,
  `date_of_birth` DATE NULL,
  `photo_url` VARCHAR(255) NULL,
  `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  `join_date` DATE NOT NULL,
  `sadhu_level` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_member_profiles_user` (`user_id`),
  UNIQUE KEY `uq_member_profiles_member_code` (`member_code`),
  KEY `idx_member_profiles_status` (`status`),
  CONSTRAINT `fk_member_profiles_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `attendance_sessions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `session_code` CHAR(32) NOT NULL,
  `session_date` DATE NOT NULL,
  `session_type` VARCHAR(100) NOT NULL,
  `status` ENUM('active', 'closed', 'cancelled') NOT NULL DEFAULT 'active',
  `notes` TEXT NULL,
  `cutoff_time` TIME NULL,
  `qr_expires_at` DATETIME NULL,
  `closing_notes` TEXT NULL,
  `activated_at` DATETIME NULL,
  `closed_at` DATETIME NULL,
  `created_by` BIGINT UNSIGNED NOT NULL,
  `closed_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_attendance_sessions_session_code` (`session_code`),
  KEY `idx_attendance_sessions_date` (`session_date`),
  KEY `idx_attendance_sessions_status` (`status`),
  KEY `idx_attendance_sessions_created_by` (`created_by`),
  CONSTRAINT `fk_attendance_sessions_created_by`
    FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,
  CONSTRAINT `fk_attendance_sessions_closed_by`
    FOREIGN KEY (`closed_by`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `attendance_records` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `session_id` BIGINT UNSIGNED NOT NULL,
  `member_id` BIGINT UNSIGNED NOT NULL,
  `attendance_type` ENUM('present', 'absent', 'late', 'on_time') NOT NULL DEFAULT 'present',
  `check_in_method` ENUM('qr', 'manual') NOT NULL DEFAULT 'qr',
  `recorded_by` BIGINT UNSIGNED NULL,
  `admin_override_type` ENUM('on_time', 'late') NULL,
  `admin_override_by` BIGINT UNSIGNED NULL,
  `admin_override_at` DATETIME NULL,
  `recorded_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_attendance_records_session_member` (`session_id`, `member_id`),
  KEY `idx_attendance_records_member` (`member_id`),
  KEY `idx_attendance_records_recorded_by` (`recorded_by`),
  KEY `idx_attendance_records_admin_override_type` (`admin_override_type`),
  KEY `idx_attendance_records_type` (`attendance_type`),
  KEY `idx_attendance_records_recorded_at` (`recorded_at`),
  CONSTRAINT `fk_attendance_records_session`
    FOREIGN KEY (`session_id`) REFERENCES `attendance_sessions` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_attendance_records_member`
    FOREIGN KEY (`member_id`) REFERENCES `member_profiles` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_attendance_records_recorded_by`
    FOREIGN KEY (`recorded_by`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE,
  CONSTRAINT `fk_attendance_records_admin_override_by`
    FOREIGN KEY (`admin_override_by`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sadhu_streaks` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `member_id` BIGINT UNSIGNED NOT NULL,
  `current_streak` INT NOT NULL DEFAULT 0,
  `longest_streak` INT NOT NULL DEFAULT 0,
  `last_attendance_date` DATE NULL,
  `life_points_balance` INT NOT NULL DEFAULT 0,
  `rewarded_sprout` TINYINT(1) NOT NULL DEFAULT 0,
  `rewarded_tree` TINYINT(1) NOT NULL DEFAULT 0,
  `rewarded_bodhi` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sadhu_streaks_member` (`member_id`),
  CONSTRAINT `fk_sadhu_streaks_member`
    FOREIGN KEY (`member_id`) REFERENCES `member_profiles` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

CREATE TABLE IF NOT EXISTS `service_points` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `member_id` BIGINT UNSIGNED NOT NULL,
  `total_earned` INT NOT NULL DEFAULT 0,
  `total_spent` INT NOT NULL DEFAULT 0,
  `balance` INT NOT NULL DEFAULT 0,
  `last_activity_date` DATE NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_service_points_member` (`member_id`),
  CONSTRAINT `fk_service_points_member`
    FOREIGN KEY (`member_id`) REFERENCES `member_profiles` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `service_point_records` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `member_id` BIGINT UNSIGNED NOT NULL,
  `type` ENUM('earn', 'spend', 'adjustment') NOT NULL DEFAULT 'earn',
  `points` INT NOT NULL,
  `reason` VARCHAR(255) NULL,
  `awarded_by` BIGINT UNSIGNED NULL,
  `award_session_id` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_service_point_records_member` (`member_id`),
  KEY `idx_service_point_records_type` (`type`),
  KEY `idx_service_point_records_created_at` (`created_at`),
  KEY `idx_service_point_records_award_session` (`award_session_id`),
  CONSTRAINT `fk_service_point_records_member`
    FOREIGN KEY (`member_id`) REFERENCES `member_profiles` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_service_point_records_awarded_by`
    FOREIGN KEY (`awarded_by`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE,
  CONSTRAINT `fk_service_point_records_award_session`
    FOREIGN KEY (`award_session_id`) REFERENCES `attendance_sessions` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `donations` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `amount` DECIMAL(15,2) NOT NULL,
  `notes` TEXT NULL,
  `donation_date` DATETIME NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_donations_user` (`user_id`),
  KEY `idx_donations_date` (`donation_date`),
  CONSTRAINT `fk_donations_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `gallery` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `file_url` VARCHAR(255) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `description` TEXT NULL,
  `file_type` ENUM('image', 'video') NOT NULL DEFAULT 'image',
  `category` VARCHAR(100) NOT NULL DEFAULT 'general',
  `file_size` BIGINT NULL,
  `mime_type` VARCHAR(100) NULL,
  `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'draft',
  `post_key` VARCHAR(80) NULL,
  `display_order` INT NOT NULL DEFAULT 0,
  `post_order` BIGINT NOT NULL DEFAULT 0,
  `uploaded_by` BIGINT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  KEY `idx_gallery_uploaded_by` (`uploaded_by`),
  KEY `idx_gallery_status` (`status`),
  KEY `idx_gallery_deleted_at` (`deleted_at`),
  KEY `idx_gallery_post_key` (`post_key`),
  KEY `idx_gallery_post_order` (`post_order`),
  CONSTRAINT `fk_gallery_uploaded_by`
    FOREIGN KEY (`uploaded_by`) REFERENCES `users` (`id`)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `announcements` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(255) NOT NULL,
  `summary` TEXT NULL,
  `content` LONGTEXT NOT NULL,
  `cover_image` VARCHAR(255) NULL,
  `media_type` ENUM('image', 'video') NOT NULL DEFAULT 'image',
  `audience` ENUM('public', 'member', 'all', 'donor') NOT NULL DEFAULT 'all',
  `status` ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'draft',
  `is_pinned` TINYINT(1) NOT NULL DEFAULT 0,
  `published_at` DATETIME NULL,
  `expires_at` DATETIME NULL,
  `recurrence_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `recurrence_pattern` ENUM('weekly', 'monthly_date', 'monthly_weekday', 'yearly_date') NULL,
  `recurrence_day_of_week` TINYINT UNSIGNED NULL,
  `recurrence_week_of_month` TINYINT UNSIGNED NULL,
  `recurrence_day_of_month` TINYINT UNSIGNED NULL,
  `recurrence_month_of_year` TINYINT UNSIGNED NULL,
  `recurrence_time` TIME NULL,
  `recurrence_limit` INT UNSIGNED NULL,
  `created_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  KEY `idx_announcements_status` (`status`),
  KEY `idx_announcements_audience` (`audience`),
  KEY `idx_announcements_published_at` (`published_at`),
  KEY `idx_announcements_deleted_at` (`deleted_at`),
  CONSTRAINT `fk_announcements_created_by`
    FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `events` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(255) NOT NULL,
  `description` TEXT NULL,
  `date` DATE NULL,
  `start_time` TIME NULL,
  `end_time` TIME NULL,
  `location_name` VARCHAR(255) NULL,
  `category` ENUM('ceremony', 'dharma_talk', 'meditation', 'youth', 'social', 'routine', 'general') NOT NULL DEFAULT 'general',
  `capacity` INT UNSIGNED NULL,
  `speaker` VARCHAR(255) NULL,
  `topic` VARCHAR(255) NULL,
  `is_routine` TINYINT(1) NOT NULL DEFAULT 0,
  `routine_type` ENUM('weekly', 'monthly_date', 'monthly_weekday') NULL,
  `day_of_week` TINYINT UNSIGNED NULL,
  `week_of_month` TINYINT UNSIGNED NULL,
  `day_of_month` TINYINT UNSIGNED NULL,
  `has_speaker` TINYINT(1) NOT NULL DEFAULT 0,
  `end_time_mode` ENUM('fixed', 'until_finished') NOT NULL DEFAULT 'fixed',
  `use_capacity` TINYINT(1) NOT NULL DEFAULT 0,
  `hide_participant_count` TINYINT(1) NOT NULL DEFAULT 0,
  `minimum_participants` INT UNSIGNED NULL,
  `is_holiday` TINYINT(1) NOT NULL DEFAULT 0,
  `holiday_note` VARCHAR(255) NULL,
  `sort_order` BIGINT NOT NULL DEFAULT 0,
  `status` ENUM('draft', 'published', 'cancelled', 'archived') NOT NULL DEFAULT 'draft',
  `cover_image` VARCHAR(255) NULL,
  `created_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  KEY `idx_events_date` (`date`),
  KEY `idx_events_status` (`status`),
  KEY `idx_events_deleted_at` (`deleted_at`),
  KEY `idx_events_created_by` (`created_by`),
  KEY `idx_events_sort_order` (`sort_order`),
  CONSTRAINT `fk_events_created_by`
    FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `event_registrations` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `event_id` BIGINT UNSIGNED NOT NULL,
  `member_id` BIGINT UNSIGNED NOT NULL,
  `registration_status` ENUM('registered', 'cancelled', 'attended') NOT NULL DEFAULT 'registered',
  `notes` VARCHAR(255) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_event_registrations_event_member` (`event_id`, `member_id`),
  KEY `idx_event_registrations_member` (`member_id`),
  KEY `idx_event_registrations_status` (`registration_status`),
  CONSTRAINT `fk_event_registrations_event`
    FOREIGN KEY (`event_id`) REFERENCES `events` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_event_registrations_member`
    FOREIGN KEY (`member_id`) REFERENCES `member_profiles` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `event_reviews` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `event_id` BIGINT UNSIGNED NOT NULL,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `attendance_id` BIGINT UNSIGNED NULL,
  `rating` TINYINT UNSIGNED NOT NULL,
  `comment` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_event_reviews_event_user` (`event_id`, `user_id`),
  KEY `idx_event_reviews_event` (`event_id`),
  KEY `idx_event_reviews_user` (`user_id`),
  KEY `idx_event_reviews_attendance` (`attendance_id`),
  CONSTRAINT `fk_event_reviews_event`
    FOREIGN KEY (`event_id`) REFERENCES `events` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_event_reviews_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_event_reviews_attendance`
    FOREIGN KEY (`attendance_id`) REFERENCES `event_registrations` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE,
  CONSTRAINT `chk_event_reviews_rating`
    CHECK (`rating` BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `donor_status_requests` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `request_type` ENUM('become_donor', 'stop_donor') NOT NULL,
  `status` ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  `requester_note` TEXT NULL,
  `admin_note` TEXT NULL,
  `resolved_by` BIGINT UNSIGNED NULL,
  `resolved_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_donor_status_requests_user` (`user_id`),
  KEY `idx_donor_status_requests_status` (`status`),
  CONSTRAINT `fk_donor_status_requests_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_donor_status_requests_resolved_by`
    FOREIGN KEY (`resolved_by`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `donor_donation_submissions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `submission_thread_id` BIGINT UNSIGNED NULL,
  `appeal_parent_submission_id` BIGINT UNSIGNED NULL,
  `amount` DECIMAL(15,2) NOT NULL,
  `payment_date` DATETIME NOT NULL,
  `proof_image` VARCHAR(255) NOT NULL,
  `note` TEXT NULL,
  `status` ENUM('waiting_verification', 'approved', 'rejected', 'need_confirmation') NOT NULL DEFAULT 'waiting_verification',
  `admin_note` TEXT NULL,
  `reviewed_by` BIGINT UNSIGNED NULL,
  `reviewed_at` DATETIME NULL,
  `linked_donation_id` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_donor_donation_submissions_user` (`user_id`),
  KEY `idx_donor_donation_submissions_status` (`status`),
  KEY `idx_donor_donation_submissions_thread` (`submission_thread_id`),
  KEY `idx_donor_donation_submissions_appeal_parent` (`appeal_parent_submission_id`),
  CONSTRAINT `fk_donor_donation_submissions_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_donor_donation_submissions_reviewed_by`
    FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE,
  CONSTRAINT `fk_donor_donation_submissions_linked_donation`
    FOREIGN KEY (`linked_donation_id`) REFERENCES `donations` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `donor_reminder_settings` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `reminder_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `reminder_type` ENUM('monthly', 'yearly') NOT NULL DEFAULT 'monthly',
  `day_of_month` TINYINT UNSIGNED NULL,
  `month_of_year` TINYINT UNSIGNED NULL,
  `reminder_time` TIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_donor_reminder_user` (`user_id`),
  CONSTRAINT `fk_donor_reminder_settings_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `donor_audit_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `actor_user_id` BIGINT UNSIGNED NOT NULL,
  `target_user_id` BIGINT UNSIGNED NULL,
  `entity_type` ENUM('donor_request', 'donation_submission') NOT NULL,
  `entity_id` BIGINT UNSIGNED NOT NULL,
  `action` VARCHAR(100) NOT NULL,
  `from_status` VARCHAR(50) NULL,
  `to_status` VARCHAR(50) NULL,
  `note` TEXT NULL,
  `metadata` JSON NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_donor_audit_actor` (`actor_user_id`),
  KEY `idx_donor_audit_target` (`target_user_id`),
  KEY `idx_donor_audit_entity` (`entity_type`, `entity_id`),
  CONSTRAINT `fk_donor_audit_actor`
    FOREIGN KEY (`actor_user_id`) REFERENCES `users` (`id`)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,
  CONSTRAINT `fk_donor_audit_target`
    FOREIGN KEY (`target_user_id`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `service_point_requests` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `member_id` BIGINT UNSIGNED NOT NULL,
  `reward_name` VARCHAR(255) NOT NULL,
  `requested_points` INT NOT NULL DEFAULT 4,
  `status` VARCHAR(32) NOT NULL DEFAULT 'pending',
  `request_notes` TEXT NULL,
  `admin_notes` TEXT NULL,
  `requested_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `resolved_at` TIMESTAMP NULL DEFAULT NULL,
  `resolved_by` BIGINT UNSIGNED NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_service_point_requests_member_id` (`member_id`),
  KEY `idx_service_point_requests_status` (`status`),
  CONSTRAINT `fk_service_point_requests_member`
    FOREIGN KEY (`member_id`) REFERENCES `member_profiles` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_service_point_requests_resolved_by`
    FOREIGN KEY (`resolved_by`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_notifications` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `type` ENUM('announcement', 'donor_reminder') NOT NULL DEFAULT 'donor_reminder',
  `title` VARCHAR(255) NOT NULL,
  `message` TEXT NOT NULL,
  `occurrence_key` VARCHAR(120) NOT NULL,
  `metadata` JSON NULL,
  `read_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_user_notification_occurrence` (`user_id`, `type`, `occurrence_key`),
  KEY `idx_user_notifications_user_created` (`user_id`, `created_at`),
  KEY `idx_user_notifications_user_read` (`user_id`, `read_at`),
  CONSTRAINT `fk_user_notifications_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Optional starter admin template:
-- Generate a real bcrypt hash before using this.
-- INSERT INTO users (email, username, password, full_name, phone, role, status, is_donor)
-- VALUES ('admin@example.com', 'admin', '$2b$10$replace.with.real.bcrypt.hash', 'PTIJS Admin', NULL, 'admin', 'active', 0);
