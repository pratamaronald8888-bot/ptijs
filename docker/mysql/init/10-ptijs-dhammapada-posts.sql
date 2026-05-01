CREATE TABLE IF NOT EXISTS `dhammapada_posts` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `verse_id` BIGINT UNSIGNED NOT NULL,
  `title_override` VARCHAR(255) NULL,
  `caption` TEXT NULL,
  `status` ENUM('draft', 'scheduled', 'published', 'archived') NOT NULL DEFAULT 'draft',
  `scheduled_for` DATETIME NULL,
  `published_at` DATETIME NULL,
  `created_by` BIGINT UNSIGNED NULL,
  `updated_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_dhammapada_posts_status` (`status`),
  KEY `idx_dhammapada_posts_scheduled_for` (`scheduled_for`),
  KEY `idx_dhammapada_posts_published_at` (`published_at`),
  KEY `idx_dhammapada_posts_verse_id` (`verse_id`),
  CONSTRAINT `fk_dhammapada_posts_verse`
    FOREIGN KEY (`verse_id`) REFERENCES `dhammapada_verses` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_dhammapada_posts_created_by`
    FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE,
  CONSTRAINT `fk_dhammapada_posts_updated_by`
    FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
