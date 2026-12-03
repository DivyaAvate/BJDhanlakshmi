-- ============================================================================
-- Migration: 20261203_001_winner_notifications_pending.up.sql
-- Project: Dhanlakshmi Mahaevents
-- Description:
--   Queue/audit table for winner messages. While WINNER_NOTIFICATIONS_ENABLED is
--   false, every winner message is recorded here with status BLOCKED instead of
--   being sent, so it can be sent later from an admin action.
--   winner_id has no FK on purpose: winners rows can be reverted (moved to
--   winners_reverted) and the notification history must survive that.
-- Safety: Idempotent, additive only.
-- ============================================================================

CREATE TABLE IF NOT EXISTS `winner_notifications_pending` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `winner_id` BIGINT NULL DEFAULT NULL,
  `customer_id` INT NULL DEFAULT NULL,
  `channel` VARCHAR(20) NOT NULL,
  `template` VARCHAR(100) NOT NULL,
  `payload` JSON NOT NULL,
  `status` ENUM('BLOCKED','SENT','FAILED') NOT NULL DEFAULT 'BLOCKED',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `sent_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_wnp_status_created` (`status`, `created_at`),
  KEY `idx_wnp_winner` (`winner_id`),
  KEY `idx_wnp_customer` (`customer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
