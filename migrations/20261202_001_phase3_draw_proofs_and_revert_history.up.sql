-- ============================================================================
-- Migration: 20261202_001_phase3_draw_proofs_and_revert_history.up.sql
-- Project: Dhanlakshmi Mahaevents
-- Description:
--   1. Creates `draw_batch_proofs` for deterministic CSPRNG draw verification.
--   2. Ensures `draw_batches.status` includes 'REVERTED' and adds `reverted_at`,
--      `reverted_by_admin_id`, and `revert_reason`.
--   3. Creates `winners_reverted` preserving full winner history upon revert.
-- Safety: Idempotent and non-destructive.
-- ============================================================================

SET FOREIGN_KEY_CHECKS = 0;

-- 1. Verifiable draw proofs table
CREATE TABLE IF NOT EXISTS `draw_batch_proofs` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `batch_id` VARCHAR(100) NOT NULL,
  `algorithm_version` VARCHAR(64) NOT NULL,
  `seed_hex` CHAR(64) NOT NULL,
  `candidates_hash` CHAR(64) NOT NULL,
  `candidate_count` INT NOT NULL DEFAULT 0,
  `candidates_json` LONGTEXT NOT NULL,
  `prize_slots_json` LONGTEXT NOT NULL,
  `winners_hash` CHAR(64) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_draw_batch_proofs_batch_id` (`batch_id`),
  KEY `idx_draw_batch_proofs_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Ensure draw_batches.status includes REVERTED + add revert metadata columns
ALTER TABLE `draw_batches`
  MODIFY COLUMN `status` ENUM('IN_PROGRESS','COMPLETED','FAILED','REVERTED') NOT NULL DEFAULT 'IN_PROGRESS';

SET @hasRevertedAt := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_batches' AND COLUMN_NAME = 'reverted_at'
);
SET @sqlRevertedAt := IF(
  @hasRevertedAt = 0,
  'ALTER TABLE `draw_batches` ADD COLUMN `reverted_at` TIMESTAMP NULL DEFAULT NULL AFTER `completed_at`',
  'SELECT 1'
);
PREPARE stmtRevertedAt FROM @sqlRevertedAt;
EXECUTE stmtRevertedAt;
DEALLOCATE PREPARE stmtRevertedAt;

SET @hasRevertedBy := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_batches' AND COLUMN_NAME = 'reverted_by_admin_id'
);
SET @sqlRevertedBy := IF(
  @hasRevertedBy = 0,
  'ALTER TABLE `draw_batches` ADD COLUMN `reverted_by_admin_id` INT NULL DEFAULT NULL AFTER `reverted_at`',
  'SELECT 1'
);
PREPARE stmtRevertedBy FROM @sqlRevertedBy;
EXECUTE stmtRevertedBy;
DEALLOCATE PREPARE stmtRevertedBy;

SET @hasRevertReason := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_batches' AND COLUMN_NAME = 'revert_reason'
);
SET @sqlRevertReason := IF(
  @hasRevertReason = 0,
  'ALTER TABLE `draw_batches` ADD COLUMN `revert_reason` TEXT NULL AFTER `reverted_by_admin_id`',
  'SELECT 1'
);
PREPARE stmtRevertReason FROM @sqlRevertReason;
EXECUTE stmtRevertReason;
DEALLOCATE PREPARE stmtRevertReason;

-- 3. Winners reverted archive table (exact columns as `winners` + reverted_at + revert_log_id; no unique coupon constraint)
CREATE TABLE IF NOT EXISTS `winners_reverted` (
  `id` BIGINT NOT NULL,
  `customer_id` INT NOT NULL,
  `retailer_id` INT NOT NULL,
  `coupon_id` VARCHAR(50) NOT NULL,
  `loan_number` VARCHAR(100) DEFAULT NULL,
  `prize_id` INT NOT NULL,
  `announced` TINYINT(1) DEFAULT '0',
  `won_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `draw_audit_id` INT DEFAULT NULL,
  `batch_id` VARCHAR(100) DEFAULT NULL,
  `reveal_order` INT DEFAULT NULL,
  `reverted_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `revert_log_id` BIGINT DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_winners_rev_batch` (`batch_id`, `reveal_order`),
  KEY `idx_winners_rev_log` (`revert_log_id`),
  KEY `idx_winners_rev_coupon` (`coupon_id`),
  KEY `idx_winners_rev_customer` (`customer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
