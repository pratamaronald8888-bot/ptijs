USE `ptijs`;

SET @idx_donations_user_date_exists := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'donations'
    AND INDEX_NAME = 'idx_donations_user_date'
);
SET @idx_donations_user_date_sql := IF(
  @idx_donations_user_date_exists = 0,
  'ALTER TABLE `donations` ADD INDEX `idx_donations_user_date` (`user_id`, `donation_date`, `id`)',
  'SELECT 1'
);
PREPARE idx_donations_user_date_stmt FROM @idx_donations_user_date_sql;
EXECUTE idx_donations_user_date_stmt;
DEALLOCATE PREPARE idx_donations_user_date_stmt;

SET @idx_donations_date_user_exists := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'donations'
    AND INDEX_NAME = 'idx_donations_date_user'
);
SET @idx_donations_date_user_sql := IF(
  @idx_donations_date_user_exists = 0,
  'ALTER TABLE `donations` ADD INDEX `idx_donations_date_user` (`donation_date`, `user_id`, `id`)',
  'SELECT 1'
);
PREPARE idx_donations_date_user_stmt FROM @idx_donations_date_user_sql;
EXECUTE idx_donations_date_user_stmt;
DEALLOCATE PREPARE idx_donations_date_user_stmt;

SET @idx_user_notifications_user_created_exists := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'user_notifications'
    AND INDEX_NAME = 'idx_user_notifications_user_created'
);
SET @idx_user_notifications_user_created_sql := IF(
  @idx_user_notifications_user_created_exists = 0,
  'ALTER TABLE `user_notifications` ADD INDEX `idx_user_notifications_user_created` (`user_id`, `created_at`, `id`)',
  'SELECT 1'
);
PREPARE idx_user_notifications_user_created_stmt FROM @idx_user_notifications_user_created_sql;
EXECUTE idx_user_notifications_user_created_stmt;
DEALLOCATE PREPARE idx_user_notifications_user_created_stmt;

SET @idx_donor_submissions_user_created_exists := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'donor_donation_submissions'
    AND INDEX_NAME = 'idx_donor_submissions_user_created'
);
SET @idx_donor_submissions_user_created_sql := IF(
  @idx_donor_submissions_user_created_exists = 0,
  'ALTER TABLE `donor_donation_submissions` ADD INDEX `idx_donor_submissions_user_created` (`user_id`, `created_at`, `id`)',
  'SELECT 1'
);
PREPARE idx_donor_submissions_user_created_stmt FROM @idx_donor_submissions_user_created_sql;
EXECUTE idx_donor_submissions_user_created_stmt;
DEALLOCATE PREPARE idx_donor_submissions_user_created_stmt;

SET @idx_attendance_records_session_member_exists := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'attendance_records'
    AND INDEX_NAME = 'idx_attendance_records_session_member'
);
SET @idx_attendance_records_session_member_sql := IF(
  @idx_attendance_records_session_member_exists = 0,
  'ALTER TABLE `attendance_records` ADD INDEX `idx_attendance_records_session_member` (`session_id`, `member_id`, `recorded_at`)',
  'SELECT 1'
);
PREPARE idx_attendance_records_session_member_stmt FROM @idx_attendance_records_session_member_sql;
EXECUTE idx_attendance_records_session_member_stmt;
DEALLOCATE PREPARE idx_attendance_records_session_member_stmt;

SET @idx_attendance_sessions_status_date_exists := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'attendance_sessions'
    AND INDEX_NAME = 'idx_attendance_sessions_status_date'
);
SET @idx_attendance_sessions_status_date_sql := IF(
  @idx_attendance_sessions_status_date_exists = 0,
  'ALTER TABLE `attendance_sessions` ADD INDEX `idx_attendance_sessions_status_date` (`status`, `session_date`, `created_at`, `id`)',
  'SELECT 1'
);
PREPARE idx_attendance_sessions_status_date_stmt FROM @idx_attendance_sessions_status_date_sql;
EXECUTE idx_attendance_sessions_status_date_stmt;
DEALLOCATE PREPARE idx_attendance_sessions_status_date_stmt;
