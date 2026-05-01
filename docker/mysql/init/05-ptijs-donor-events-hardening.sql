USE `ptijs`;

SET @donor_submission_thread_exists := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'donor_donation_submissions'
    AND COLUMN_NAME = 'submission_thread_id'
);
SET @donor_submission_thread_sql := IF(
  @donor_submission_thread_exists = 0,
  'ALTER TABLE `donor_donation_submissions` ADD COLUMN `submission_thread_id` BIGINT UNSIGNED NULL AFTER `user_id`',
  'SELECT 1'
);
PREPARE donor_submission_thread_stmt FROM @donor_submission_thread_sql;
EXECUTE donor_submission_thread_stmt;
DEALLOCATE PREPARE donor_submission_thread_stmt;

SET @donor_submission_appeal_exists := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'donor_donation_submissions'
    AND COLUMN_NAME = 'appeal_parent_submission_id'
);
SET @donor_submission_appeal_sql := IF(
  @donor_submission_appeal_exists = 0,
  'ALTER TABLE `donor_donation_submissions` ADD COLUMN `appeal_parent_submission_id` BIGINT UNSIGNED NULL AFTER `submission_thread_id`',
  'SELECT 1'
);
PREPARE donor_submission_appeal_stmt FROM @donor_submission_appeal_sql;
EXECUTE donor_submission_appeal_stmt;
DEALLOCATE PREPARE donor_submission_appeal_stmt;

SET @donor_submission_thread_index_exists := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'donor_donation_submissions'
    AND INDEX_NAME = 'idx_donor_donation_submissions_thread'
);
SET @donor_submission_thread_index_sql := IF(
  @donor_submission_thread_index_exists = 0,
  'ALTER TABLE `donor_donation_submissions` ADD INDEX `idx_donor_donation_submissions_thread` (`submission_thread_id`)',
  'SELECT 1'
);
PREPARE donor_submission_thread_index_stmt FROM @donor_submission_thread_index_sql;
EXECUTE donor_submission_thread_index_stmt;
DEALLOCATE PREPARE donor_submission_thread_index_stmt;

SET @donor_submission_appeal_index_exists := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'donor_donation_submissions'
    AND INDEX_NAME = 'idx_donor_donation_submissions_appeal_parent'
);
SET @donor_submission_appeal_index_sql := IF(
  @donor_submission_appeal_index_exists = 0,
  'ALTER TABLE `donor_donation_submissions` ADD INDEX `idx_donor_donation_submissions_appeal_parent` (`appeal_parent_submission_id`)',
  'SELECT 1'
);
PREPARE donor_submission_appeal_index_stmt FROM @donor_submission_appeal_index_sql;
EXECUTE donor_submission_appeal_index_stmt;
DEALLOCATE PREPARE donor_submission_appeal_index_stmt;

UPDATE `donor_donation_submissions`
SET `submission_thread_id` = `id`
WHERE `submission_thread_id` IS NULL;

SET @events_sort_order_index_exists := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'events'
    AND INDEX_NAME = 'idx_events_sort_order'
);
SET @events_sort_order_index_sql := IF(
  @events_sort_order_index_exists = 0,
  'ALTER TABLE `events` ADD INDEX `idx_events_sort_order` (`sort_order`)',
  'SELECT 1'
);
PREPARE events_sort_order_index_stmt FROM @events_sort_order_index_sql;
EXECUTE events_sort_order_index_stmt;
DEALLOCATE PREPARE events_sort_order_index_stmt;

UPDATE `events`
SET `sort_order` = `id`
WHERE `sort_order` IS NULL OR `sort_order` = 0;
