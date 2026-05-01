USE `ptijs`;

SET @gallery_post_key_exists := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'gallery'
    AND COLUMN_NAME = 'post_key'
);
SET @gallery_post_key_sql := IF(
  @gallery_post_key_exists = 0,
  'ALTER TABLE `gallery` ADD COLUMN `post_key` VARCHAR(80) NULL AFTER `status`',
  'SELECT 1'
);
PREPARE gallery_post_key_stmt FROM @gallery_post_key_sql;
EXECUTE gallery_post_key_stmt;
DEALLOCATE PREPARE gallery_post_key_stmt;

SET @gallery_display_order_exists := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'gallery'
    AND COLUMN_NAME = 'display_order'
);
SET @gallery_display_order_sql := IF(
  @gallery_display_order_exists = 0,
  'ALTER TABLE `gallery` ADD COLUMN `display_order` INT NOT NULL DEFAULT 0 AFTER `post_key`',
  'SELECT 1'
);
PREPARE gallery_display_order_stmt FROM @gallery_display_order_sql;
EXECUTE gallery_display_order_stmt;
DEALLOCATE PREPARE gallery_display_order_stmt;

SET @gallery_post_order_exists := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'gallery'
    AND COLUMN_NAME = 'post_order'
);
SET @gallery_post_order_sql := IF(
  @gallery_post_order_exists = 0,
  'ALTER TABLE `gallery` ADD COLUMN `post_order` BIGINT NOT NULL DEFAULT 0 AFTER `display_order`',
  'SELECT 1'
);
PREPARE gallery_post_order_stmt FROM @gallery_post_order_sql;
EXECUTE gallery_post_order_stmt;
DEALLOCATE PREPARE gallery_post_order_stmt;

SET @gallery_post_key_index_exists := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'gallery'
    AND INDEX_NAME = 'idx_gallery_post_key'
);
SET @gallery_post_key_index_sql := IF(
  @gallery_post_key_index_exists = 0,
  'ALTER TABLE `gallery` ADD INDEX `idx_gallery_post_key` (`post_key`)',
  'SELECT 1'
);
PREPARE gallery_post_key_index_stmt FROM @gallery_post_key_index_sql;
EXECUTE gallery_post_key_index_stmt;
DEALLOCATE PREPARE gallery_post_key_index_stmt;

SET @gallery_post_order_index_exists := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'gallery'
    AND INDEX_NAME = 'idx_gallery_post_order'
);
SET @gallery_post_order_index_sql := IF(
  @gallery_post_order_index_exists = 0,
  'ALTER TABLE `gallery` ADD INDEX `idx_gallery_post_order` (`post_order`)',
  'SELECT 1'
);
PREPARE gallery_post_order_index_stmt FROM @gallery_post_order_index_sql;
EXECUTE gallery_post_order_index_stmt;
DEALLOCATE PREPARE gallery_post_order_index_stmt;

UPDATE `gallery`
SET `post_key` = CONCAT('single-', `id`)
WHERE (`post_key` IS NULL OR `post_key` = '')
  AND `deleted_at` IS NULL;

UPDATE `gallery`
SET `display_order` = 0
WHERE `display_order` IS NULL;

UPDATE `gallery`
SET `post_order` = COALESCE(NULLIF(`post_order`, 0), UNIX_TIMESTAMP(COALESCE(`created_at`, NOW())))
WHERE `post_order` IS NULL OR `post_order` = 0;
