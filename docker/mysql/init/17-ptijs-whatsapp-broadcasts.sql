CREATE TABLE IF NOT EXISTS `whatsapp_broadcasts` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(160) NOT NULL,
  `audience` VARCHAR(60) NOT NULL,
  `message` TEXT NOT NULL,
  `status` ENUM('draft', 'queued', 'processing', 'completed', 'failed', 'cancelled') NOT NULL DEFAULT 'queued',
  `total_count` INT NOT NULL DEFAULT 0,
  `queued_count` INT NOT NULL DEFAULT 0,
  `sent_count` INT NOT NULL DEFAULT 0,
  `failed_count` INT NOT NULL DEFAULT 0,
  `skipped_count` INT NOT NULL DEFAULT 0,
  `created_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_whatsapp_broadcasts_status` (`status`),
  KEY `idx_whatsapp_broadcasts_created_by` (`created_by`),
  CONSTRAINT `fk_whatsapp_broadcasts_created_by`
    FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `whatsapp_messages` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `broadcast_id` BIGINT UNSIGNED NULL,
  `target_user_id` BIGINT UNSIGNED NULL,
  `target_name` VARCHAR(160) NULL,
  `target_phone` VARCHAR(40) NOT NULL,
  `normalized_phone` VARCHAR(40) NULL,
  `message` TEXT NOT NULL,
  `status` ENUM('queued', 'sending', 'sent', 'failed', 'skipped') NOT NULL DEFAULT 'queued',
  `provider` VARCHAR(40) NOT NULL DEFAULT 'whatsapp-web.js',
  `attempt_count` INT NOT NULL DEFAULT 0,
  `last_error` VARCHAR(255) NULL,
  `sent_at` DATETIME NULL,
  `created_by` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_whatsapp_messages_status_created` (`status`, `created_at`),
  KEY `idx_whatsapp_messages_broadcast` (`broadcast_id`),
  KEY `idx_whatsapp_messages_target_user` (`target_user_id`),
  CONSTRAINT `fk_whatsapp_messages_broadcast`
    FOREIGN KEY (`broadcast_id`) REFERENCES `whatsapp_broadcasts` (`id`)
    ON DELETE SET NULL,
  CONSTRAINT `fk_whatsapp_messages_target_user`
    FOREIGN KEY (`target_user_id`) REFERENCES `users` (`id`)
    ON DELETE SET NULL,
  CONSTRAINT `fk_whatsapp_messages_created_by`
    FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
