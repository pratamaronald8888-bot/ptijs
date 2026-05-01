CREATE TABLE IF NOT EXISTS `admin_audit_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `action` VARCHAR(120) NOT NULL,
  `entity_type` VARCHAR(80) NULL,
  `entity_id` VARCHAR(120) NULL,
  `status` ENUM('success', 'failure', 'denied') NOT NULL DEFAULT 'success',
  `actor_user_id` BIGINT UNSIGNED NULL,
  `actor_email` VARCHAR(255) NULL,
  `actor_role` VARCHAR(40) NULL,
  `request_id` VARCHAR(80) NULL,
  `ip_address` VARCHAR(80) NULL,
  `user_agent` VARCHAR(255) NULL,
  `metadata` JSON NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_admin_audit_created_at` (`created_at`),
  KEY `idx_admin_audit_actor` (`actor_user_id`),
  KEY `idx_admin_audit_action` (`action`),
  KEY `idx_admin_audit_entity` (`entity_type`, `entity_id`),
  CONSTRAINT `fk_admin_audit_actor`
    FOREIGN KEY (`actor_user_id`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
