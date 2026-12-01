-- ============================================================================
-- Migration: 20261017_001_lucky_draw_batches_and_zsm_rules.up.sql
-- Project: Dhanlakshmi Mahaevents
-- Description: 
--   1. Creates `zsm_draw_rules` table for configurable prize distribution rules per ZSM.
--   2. Seeds confirmed 5-condition coupon-to-gift rules for ZSM 1 and ZSM 2 (2000 coupons -> 141 gifts).
--   3. Creates `draw_batches` table to track draw batches, recovery state, and sequential reveals.
--   4. Adds `batch_id` and `reveal_order` columns to `winners` table.
-- Safety: 100% Non-destructive, idempotent, safe to re-run.
-- ============================================================================

SET FOREIGN_KEY_CHECKS = 0;

-- 1. ZSM Draw Distribution Rules Table
CREATE TABLE IF NOT EXISTS `zsm_draw_rules` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `zsm_id` INT NOT NULL,
  `tier_level` ENUM('BSM', 'ASM', 'RSM', 'ZSM') NOT NULL DEFAULT 'BSM',
  `min_coupons` INT NOT NULL DEFAULT 0,
  `max_coupons` INT NULL,
  `condition_name` VARCHAR(100) NOT NULL,
  `total_gifts` INT NOT NULL,
  `gift_breakdown` JSON NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_zsm_rule_threshold` (`zsm_id`, `tier_level`, `min_coupons`),
  KEY `idx_zsm_draw_rules_lookup` (`zsm_id`, `tier_level`, `min_coupons`),
  CONSTRAINT `fk_zsm_draw_rules_zsm` FOREIGN KEY (`zsm_id`) REFERENCES `hierarchy_users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Draw Batches Table for tracking batches & sequential reveal recovery
CREATE TABLE IF NOT EXISTS `draw_batches` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `batch_id` VARCHAR(100) NOT NULL UNIQUE,
  `draw_level` ENUM('BSM', 'ASM', 'RSM', 'ZSM') NOT NULL,
  `zsm_id` INT NOT NULL,
  `scope_id` INT NULL,
  `scope_name` VARCHAR(150) NOT NULL,
  `rule_snapshot` JSON NULL,
  `total_coupons` INT NOT NULL DEFAULT 0,
  `eligible_customers_count` INT NOT NULL DEFAULT 0,
  `total_winners_count` INT NOT NULL DEFAULT 0,
  `revealed_winners_count` INT NOT NULL DEFAULT 0,
  `status` ENUM('IN_PROGRESS', 'COMPLETED', 'FAILED') NOT NULL DEFAULT 'IN_PROGRESS',
  `created_by_admin_id` INT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `completed_at` TIMESTAMP NULL,
  PRIMARY KEY (`id`),
  KEY `idx_draw_batches_scope` (`draw_level`, `scope_id`, `status`),
  KEY `idx_draw_batches_zsm` (`zsm_id`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Ensure `rule_snapshot` column exists if table was created previously without it
SET @existColRuleSnapshot := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'draw_batches'
    AND column_name = 'rule_snapshot'
);

SET @sqlAddColRuleSnapshot := IF(
  @existColRuleSnapshot = 0,
  'ALTER TABLE `draw_batches` ADD COLUMN `rule_snapshot` JSON NULL AFTER `scope_name`',
  'SELECT 1'
);

PREPARE stmtAddColRuleSnapshot FROM @sqlAddColRuleSnapshot;
EXECUTE stmtAddColRuleSnapshot;
DEALLOCATE PREPARE stmtAddColRuleSnapshot;

-- 3. Add batch_id and reveal_order to winners if missing
SET @existWinnersBatchId := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'winners'
    AND column_name = 'batch_id'
);

SET @sqlAddWinnersBatchId := IF(
  @existWinnersBatchId = 0,
  'ALTER TABLE `winners` ADD COLUMN `batch_id` VARCHAR(100) NULL AFTER `draw_audit_id`, ADD COLUMN `reveal_order` INT NULL AFTER `batch_id`, ADD INDEX `idx_winners_batch` (`batch_id`, `reveal_order`)',
  'SELECT 1'
);

PREPARE stmtAddWinnersBatchId FROM @sqlAddWinnersBatchId;
EXECUTE stmtAddWinnersBatchId;
DEALLOCATE PREPARE stmtAddWinnersBatchId;

-- 4. Ensure reason column exists in draw_audits for administrative revert justifications
SET @existColAuditsReason := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'draw_audits'
    AND column_name = 'reason'
);
SET @sqlAddColAuditsReason := IF(
  @existColAuditsReason = 0,
  'ALTER TABLE `draw_audits` ADD COLUMN `reason` TEXT NULL AFTER `execution_time_ms`',
  'SELECT 1'
);
PREPARE stmtAddColAuditsReason FROM @sqlAddColAuditsReason;
EXECUTE stmtAddColAuditsReason;
DEALLOCATE PREPARE stmtAddColAuditsReason;

-- 4. Seed Confirmed Rules for ZSM 1 (Sandip karale, id: 472) and ZSM 2 (Praveen mishra, id: 589)
-- BSM-Level (Location-Wise) 5 Thresholds:
-- 250 coupons -> 25 gifts
-- 500 coupons -> 51 gifts
-- 1000 coupons -> 71 gifts
-- 2000 coupons -> 141 gifts (Confirmed for ZSM 2)
-- 3000 coupons -> 201 gifts

-- Seed for ZSM 1 (id: 472)
INSERT INTO `zsm_draw_rules` (`zsm_id`, `tier_level`, `min_coupons`, `max_coupons`, `condition_name`, `total_gifts`, `gift_breakdown`)
VALUES 
(
  472, 'BSM', 250, 499, '250 Coupons Condition', 25,
  JSON_ARRAY(
    JSON_OBJECT('prize_id', 49, 'name', 'Wall Clock', 'quantity', 9, 'tier', 3),
    JSON_OBJECT('prize_id', 50, 'name', 'Iron', 'quantity', 6, 'tier', 3),
    JSON_OBJECT('prize_id', 53, 'name', 'Gas Shegadi', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 58, 'name', 'Table Fan', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 54, 'name', 'Induction', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 51, 'name', 'Dinner Set', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 52, 'name', 'Silver Coin', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 56, 'name', 'Mixer', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 57, 'name', 'Home Theatre', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 46, 'name', 'Cooler', 'quantity', 1, 'tier', 2),
    JSON_OBJECT('prize_id', 64, 'name', 'Cycle', 'quantity', 2, 'tier', 2)
  )
),
(
  472, 'BSM', 500, 999, '500 Coupons Condition', 51,
  JSON_ARRAY(
    JSON_OBJECT('prize_id', 49, 'name', 'Wall Clock', 'quantity', 23, 'tier', 3),
    JSON_OBJECT('prize_id', 50, 'name', 'Iron', 'quantity', 13, 'tier', 3),
    JSON_OBJECT('prize_id', 53, 'name', 'Gas Shegadi', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 58, 'name', 'Table Fan', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 54, 'name', 'Induction', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 51, 'name', 'Dinner Set', 'quantity', 2, 'tier', 3),
    JSON_OBJECT('prize_id', 52, 'name', 'Silver Coin', 'quantity', 2, 'tier', 3),
    JSON_OBJECT('prize_id', 56, 'name', 'Mixer', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 57, 'name', 'Home Theatre', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 46, 'name', 'Cooler', 'quantity', 1, 'tier', 2),
    JSON_OBJECT('prize_id', 64, 'name', 'Cycle', 'quantity', 5, 'tier', 2)
  )
),
(
  472, 'BSM', 1000, 1999, '1,000 Coupons Condition', 71,
  JSON_ARRAY(
    JSON_OBJECT('prize_id', 49, 'name', 'Wall Clock', 'quantity', 45, 'tier', 3),
    JSON_OBJECT('prize_id', 50, 'name', 'Iron', 'quantity', 12, 'tier', 3),
    JSON_OBJECT('prize_id', 53, 'name', 'Gas Shegadi', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 58, 'name', 'Table Fan', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 54, 'name', 'Induction', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 51, 'name', 'Dinner Set', 'quantity', 2, 'tier', 3),
    JSON_OBJECT('prize_id', 52, 'name', 'Silver Coin', 'quantity', 2, 'tier', 3),
    JSON_OBJECT('prize_id', 56, 'name', 'Mixer', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 57, 'name', 'Home Theatre', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 46, 'name', 'Cooler', 'quantity', 1, 'tier', 2),
    JSON_OBJECT('prize_id', 64, 'name', 'Cycle', 'quantity', 3, 'tier', 2),
    JSON_OBJECT('prize_id', 47, 'name', 'Electric Bike', 'quantity', 1, 'tier', 2)
  )
),
(
  472, 'BSM', 2000, 2999, '2,000 Coupons Condition', 141,
  JSON_ARRAY(
    JSON_OBJECT('prize_id', 49, 'name', 'Wall Clock', 'quantity', 89, 'tier', 3),
    JSON_OBJECT('prize_id', 50, 'name', 'Iron', 'quantity', 24, 'tier', 3),
    JSON_OBJECT('prize_id', 53, 'name', 'Gas Shegadi', 'quantity', 2, 'tier', 3),
    JSON_OBJECT('prize_id', 58, 'name', 'Table Fan', 'quantity', 2, 'tier', 3),
    JSON_OBJECT('prize_id', 54, 'name', 'Induction', 'quantity', 2, 'tier', 3),
    JSON_OBJECT('prize_id', 51, 'name', 'Dinner Set', 'quantity', 4, 'tier', 3),
    JSON_OBJECT('prize_id', 52, 'name', 'Silver Coin', 'quantity', 4, 'tier', 3),
    JSON_OBJECT('prize_id', 56, 'name', 'Mixer', 'quantity', 2, 'tier', 3),
    JSON_OBJECT('prize_id', 57, 'name', 'Home Theatre', 'quantity', 2, 'tier', 3),
    JSON_OBJECT('prize_id', 46, 'name', 'Cooler', 'quantity', 2, 'tier', 2),
    JSON_OBJECT('prize_id', 64, 'name', 'Cycle', 'quantity', 6, 'tier', 2),
    JSON_OBJECT('prize_id', 47, 'name', 'Electric Bike', 'quantity', 2, 'tier', 2)
  )
),
(
  472, 'BSM', 3000, NULL, '3,000+ Coupons Condition', 201,
  JSON_ARRAY(
    JSON_OBJECT('prize_id', 49, 'name', 'Wall Clock', 'quantity', 123, 'tier', 3),
    JSON_OBJECT('prize_id', 50, 'name', 'Iron', 'quantity', 36, 'tier', 3),
    JSON_OBJECT('prize_id', 53, 'name', 'Gas Shegadi', 'quantity', 3, 'tier', 3),
    JSON_OBJECT('prize_id', 58, 'name', 'Table Fan', 'quantity', 3, 'tier', 3),
    JSON_OBJECT('prize_id', 54, 'name', 'Induction', 'quantity', 3, 'tier', 3),
    JSON_OBJECT('prize_id', 51, 'name', 'Dinner Set', 'quantity', 6, 'tier', 3),
    JSON_OBJECT('prize_id', 52, 'name', 'Silver Coin', 'quantity', 6, 'tier', 3),
    JSON_OBJECT('prize_id', 56, 'name', 'Mixer', 'quantity', 3, 'tier', 3),
    JSON_OBJECT('prize_id', 57, 'name', 'Home Theatre', 'quantity', 3, 'tier', 3),
    JSON_OBJECT('prize_id', 46, 'name', 'Cooler', 'quantity', 3, 'tier', 2),
    JSON_OBJECT('prize_id', 64, 'name', 'Cycle', 'quantity', 9, 'tier', 2),
    JSON_OBJECT('prize_id', 47, 'name', 'Electric Bike', 'quantity', 3, 'tier', 2)
  )
)
ON DUPLICATE KEY UPDATE 
  `condition_name` = VALUES(`condition_name`),
  `total_gifts` = VALUES(`total_gifts`),
  `gift_breakdown` = VALUES(`gift_breakdown`);

-- Seed Confirmed Rules for ZSM 2 (Praveen mishra, id: 589)
-- Follows identical intermediate thresholds (250, 500, 1000) as ZSM 1; final threshold is 2,000 coupons (141 gifts)
INSERT INTO `zsm_draw_rules` (`zsm_id`, `tier_level`, `min_coupons`, `max_coupons`, `condition_name`, `total_gifts`, `gift_breakdown`)
VALUES 
(
  589, 'BSM', 250, 499, '250 Coupons Condition', 25,
  JSON_ARRAY(
    JSON_OBJECT('prize_id', 49, 'name', 'Wall Clock', 'quantity', 9, 'tier', 3),
    JSON_OBJECT('prize_id', 50, 'name', 'Iron', 'quantity', 6, 'tier', 3),
    JSON_OBJECT('prize_id', 53, 'name', 'Gas Shegadi', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 58, 'name', 'Table Fan', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 54, 'name', 'Induction', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 51, 'name', 'Dinner Set', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 52, 'name', 'Silver Coin', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 56, 'name', 'Mixer', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 57, 'name', 'Home Theatre', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 46, 'name', 'Cooler', 'quantity', 1, 'tier', 2),
    JSON_OBJECT('prize_id', 64, 'name', 'Cycle', 'quantity', 2, 'tier', 2)
  )
),
(
  589, 'BSM', 500, 999, '500 Coupons Condition', 51,
  JSON_ARRAY(
    JSON_OBJECT('prize_id', 49, 'name', 'Wall Clock', 'quantity', 23, 'tier', 3),
    JSON_OBJECT('prize_id', 50, 'name', 'Iron', 'quantity', 13, 'tier', 3),
    JSON_OBJECT('prize_id', 53, 'name', 'Gas Shegadi', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 58, 'name', 'Table Fan', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 54, 'name', 'Induction', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 51, 'name', 'Dinner Set', 'quantity', 2, 'tier', 3),
    JSON_OBJECT('prize_id', 52, 'name', 'Silver Coin', 'quantity', 2, 'tier', 3),
    JSON_OBJECT('prize_id', 56, 'name', 'Mixer', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 57, 'name', 'Home Theatre', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 46, 'name', 'Cooler', 'quantity', 1, 'tier', 2),
    JSON_OBJECT('prize_id', 64, 'name', 'Cycle', 'quantity', 5, 'tier', 2)
  )
),
(
  589, 'BSM', 1000, 1999, '1,000 Coupons Condition', 71,
  JSON_ARRAY(
    JSON_OBJECT('prize_id', 49, 'name', 'Wall Clock', 'quantity', 45, 'tier', 3),
    JSON_OBJECT('prize_id', 50, 'name', 'Iron', 'quantity', 12, 'tier', 3),
    JSON_OBJECT('prize_id', 53, 'name', 'Gas Shegadi', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 58, 'name', 'Table Fan', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 54, 'name', 'Induction', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 51, 'name', 'Dinner Set', 'quantity', 2, 'tier', 3),
    JSON_OBJECT('prize_id', 52, 'name', 'Silver Coin', 'quantity', 2, 'tier', 3),
    JSON_OBJECT('prize_id', 56, 'name', 'Mixer', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 57, 'name', 'Home Theatre', 'quantity', 1, 'tier', 3),
    JSON_OBJECT('prize_id', 46, 'name', 'Cooler', 'quantity', 1, 'tier', 2),
    JSON_OBJECT('prize_id', 64, 'name', 'Cycle', 'quantity', 3, 'tier', 2),
    JSON_OBJECT('prize_id', 47, 'name', 'Electric Bike', 'quantity', 1, 'tier', 2)
  )
),
(
  589, 'BSM', 2000, NULL, '2,000 Coupons Condition (141 Gifts)', 141,
  JSON_ARRAY(
    JSON_OBJECT('prize_id', 49, 'name', 'Wall Clock', 'quantity', 89, 'tier', 3),
    JSON_OBJECT('prize_id', 50, 'name', 'Iron', 'quantity', 24, 'tier', 3),
    JSON_OBJECT('prize_id', 53, 'name', 'Gas Shegadi', 'quantity', 2, 'tier', 3),
    JSON_OBJECT('prize_id', 58, 'name', 'Table Fan', 'quantity', 2, 'tier', 3),
    JSON_OBJECT('prize_id', 54, 'name', 'Induction', 'quantity', 2, 'tier', 3),
    JSON_OBJECT('prize_id', 51, 'name', 'Dinner Set', 'quantity', 4, 'tier', 3),
    JSON_OBJECT('prize_id', 52, 'name', 'Silver Coin', 'quantity', 4, 'tier', 3),
    JSON_OBJECT('prize_id', 56, 'name', 'Mixer', 'quantity', 2, 'tier', 3),
    JSON_OBJECT('prize_id', 57, 'name', 'Home Theatre', 'quantity', 2, 'tier', 3),
    JSON_OBJECT('prize_id', 46, 'name', 'Cooler', 'quantity', 2, 'tier', 2),
    JSON_OBJECT('prize_id', 64, 'name', 'Cycle', 'quantity', 6, 'tier', 2),
    JSON_OBJECT('prize_id', 47, 'name', 'Electric Bike', 'quantity', 2, 'tier', 2)
  )
)
ON DUPLICATE KEY UPDATE 
  `condition_name` = VALUES(`condition_name`),
  `total_gifts` = VALUES(`total_gifts`),
  `gift_breakdown` = VALUES(`gift_breakdown`);

-- 5. Seed Hierarchy Level Rules:
-- ASM Level (Gold): Honda Activa (Prize 70, 1 per ASM draw)
INSERT INTO `zsm_draw_rules` (`zsm_id`, `tier_level`, `min_coupons`, `max_coupons`, `condition_name`, `total_gifts`, `gift_breakdown`)
VALUES 
(472, 'ASM', 0, NULL, 'ASM Gold Draw (Honda Activa)', 1, JSON_ARRAY(JSON_OBJECT('prize_id', 70, 'name', 'Honda Activa', 'quantity', 1, 'tier', 1))),
(589, 'ASM', 0, NULL, 'ASM Gold Draw (Honda Activa)', 1, JSON_ARRAY(JSON_OBJECT('prize_id', 70, 'name', 'Honda Activa', 'quantity', 1, 'tier', 1))),

-- RSM Level (Platinum): Alto Car (Prize 44, 1 per RSM draw)
(472, 'RSM', 0, NULL, 'RSM Platinum Draw (Alto Car)', 1, JSON_ARRAY(JSON_OBJECT('prize_id', 44, 'name', 'Alto', 'quantity', 1, 'tier', 1))),
(589, 'RSM', 0, NULL, 'RSM Platinum Draw (Alto Car)', 1, JSON_ARRAY(JSON_OBJECT('prize_id', 44, 'name', 'Alto', 'quantity', 1, 'tier', 1))),

-- ZSM Level (Diamond): 117 Prizes (Thar 1, Mobile 5, etc.)
(472, 'ZSM', 0, NULL, 'ZSM Diamond Draw (117 Prizes)', 117, JSON_ARRAY(
  JSON_OBJECT('prize_id', 42, 'name', 'Thar', 'quantity', 1, 'tier', 1),
  JSON_OBJECT('prize_id', 65, 'name', 'Mobile', 'quantity', 5, 'tier', 2),
  JSON_OBJECT('prize_id', 59, 'name', 'RO (water Purifier)', 'quantity', 5, 'tier', 2),
  JSON_OBJECT('prize_id', 66, 'name', 'Washing Machine', 'quantity', 5, 'tier', 2),
  JSON_OBJECT('prize_id', 60, 'name', 'Shilai Machine', 'quantity', 5, 'tier', 2),
  JSON_OBJECT('prize_id', 48, 'name', 'Fridge', 'quantity', 5, 'tier', 2),
  JSON_OBJECT('prize_id', 61, 'name', 'Infrared Chulha', 'quantity', 10, 'tier', 2),
  JSON_OBJECT('prize_id', 67, 'name', '43 Inch TV', 'quantity', 5, 'tier', 2),
  JSON_OBJECT('prize_id', 62, 'name', 'Sheti Fawarni Pump', 'quantity', 15, 'tier', 2),
  JSON_OBJECT('prize_id', 68, 'name', '1 Gram Gold', 'quantity', 5, 'tier', 2),
  JSON_OBJECT('prize_id', 63, 'name', 'OTG Oven', 'quantity', 56, 'tier', 2)
)),
(589, 'ZSM', 0, NULL, 'ZSM Diamond Draw (117 Prizes)', 117, JSON_ARRAY(
  JSON_OBJECT('prize_id', 42, 'name', 'Thar', 'quantity', 1, 'tier', 1),
  JSON_OBJECT('prize_id', 65, 'name', 'Mobile', 'quantity', 5, 'tier', 2),
  JSON_OBJECT('prize_id', 59, 'name', 'RO (water Purifier)', 'quantity', 5, 'tier', 2),
  JSON_OBJECT('prize_id', 66, 'name', 'Washing Machine', 'quantity', 5, 'tier', 2),
  JSON_OBJECT('prize_id', 60, 'name', 'Shilai Machine', 'quantity', 5, 'tier', 2),
  JSON_OBJECT('prize_id', 48, 'name', 'Fridge', 'quantity', 5, 'tier', 2),
  JSON_OBJECT('prize_id', 61, 'name', 'Infrared Chulha', 'quantity', 10, 'tier', 2),
  JSON_OBJECT('prize_id', 67, 'name', '43 Inch TV', 'quantity', 5, 'tier', 2),
  JSON_OBJECT('prize_id', 62, 'name', 'Sheti Fawarni Pump', 'quantity', 15, 'tier', 2),
  JSON_OBJECT('prize_id', 68, 'name', '1 Gram Gold', 'quantity', 5, 'tier', 2),
  JSON_OBJECT('prize_id', 63, 'name', 'OTG Oven', 'quantity', 56, 'tier', 2)
))
ON DUPLICATE KEY UPDATE 
  `condition_name` = VALUES(`condition_name`),
  `total_gifts` = VALUES(`total_gifts`),
  `gift_breakdown` = VALUES(`gift_breakdown`);

SET FOREIGN_KEY_CHECKS = 1;
