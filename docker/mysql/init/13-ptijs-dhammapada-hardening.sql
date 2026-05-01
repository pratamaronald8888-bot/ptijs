SET @dhammapada_badges_icon_exists = (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'dhammapada_badges'
    AND COLUMN_NAME = 'icon'
);

SET @dhammapada_badges_icon_sql = IF(
  @dhammapada_badges_icon_exists = 0,
  'ALTER TABLE dhammapada_badges ADD COLUMN icon VARCHAR(64) NULL AFTER description',
  'SELECT 1'
);

PREPARE dhammapada_badges_icon_stmt FROM @dhammapada_badges_icon_sql;
EXECUTE dhammapada_badges_icon_stmt;
DEALLOCATE PREPARE dhammapada_badges_icon_stmt;

UPDATE dhammapada_badges
SET icon = CASE code
  WHEN 'FIRST_COMMENT' THEN 'message-circle'
  WHEN 'FIRST_REFLECTION' THEN 'square-pen'
  WHEN 'ANONYMOUS_REFLECTION' THEN 'sparkles'
  WHEN 'STREAK_3' THEN 'flame'
  WHEN 'STREAK_7' THEN 'award'
  ELSE icon
END
WHERE code IN (
  'FIRST_COMMENT',
  'FIRST_REFLECTION',
  'ANONYMOUS_REFLECTION',
  'STREAK_3',
  'STREAK_7'
);

ALTER TABLE dhammapada_user_activity
  MODIFY COLUMN activity_type ENUM('read', 'comment', 'reflection') NOT NULL;
