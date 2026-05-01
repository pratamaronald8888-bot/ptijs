CREATE TABLE IF NOT EXISTS `dhammapada_chapters` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `chapter_number` INT UNSIGNED NOT NULL,
  `chapter_slug` VARCHAR(191) NOT NULL,
  `chapter_title` VARCHAR(255) NOT NULL,
  `chapter_url` VARCHAR(500) NOT NULL,
  `source_name` VARCHAR(120) NOT NULL DEFAULT 'Samaggi Phala',
  `source_url` VARCHAR(500) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_dhammapada_chapters_number` (`chapter_number`),
  UNIQUE KEY `uq_dhammapada_chapters_slug` (`chapter_slug`),
  KEY `idx_dhammapada_chapters_title` (`chapter_title`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `dhammapada_verses` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `chapter_id` BIGINT UNSIGNED NOT NULL,
  `verse_number` INT UNSIGNED NOT NULL,
  `verse_label` VARCHAR(32) NULL,
  `verse_text` LONGTEXT NOT NULL,
  `story_title` VARCHAR(255) NULL,
  `story_slug` VARCHAR(255) NULL,
  `story_url` VARCHAR(500) NULL,
  `story_text` LONGTEXT NULL,
  `story_status` ENUM('success', 'failed', 'resolved_by_fallback', 'redirected', 'skipped_no_story_url') NOT NULL DEFAULT 'failed',
  `story_error_message` TEXT NULL,
  `story_source_url` VARCHAR(500) NULL,
  `story_source_name` VARCHAR(120) NULL,
  `story_fetch_method` ENUM('existing', 'axios', 'fallback_slug', 'search', 'playwright', 'alternate_source') NULL,
  `story_last_checked_at` DATETIME NULL,
  `source_name` VARCHAR(120) NOT NULL DEFAULT 'Samaggi Phala',
  `source_url` VARCHAR(500) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_dhammapada_verses_chapter_verse` (`chapter_id`, `verse_number`),
  KEY `idx_dhammapada_verses_status` (`story_status`),
  KEY `idx_dhammapada_verses_story_url` (`story_url`(191)),
  KEY `idx_dhammapada_verses_last_checked` (`story_last_checked_at`),
  KEY `idx_dhammapada_verses_deleted_at` (`deleted_at`),
  CONSTRAINT `fk_dhammapada_verses_chapter`
    FOREIGN KEY (`chapter_id`) REFERENCES `dhammapada_chapters` (`id`)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
