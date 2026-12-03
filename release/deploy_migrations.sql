-- ============================================================================
-- release/deploy_migrations.sql
-- Project : B.J. Dhanlakshmi Mahaevents
-- Target  : production database (MariaDB 11.8.x; also verified on MySQL 8.0 and MariaDB 10.4)
-- Branch  : feature/draw-hardening
--
-- Brings a production schema (as in the u934134476_new dump) up to the schema
-- of the current release. Contains ONLY the migrations production is missing,
-- in migrations/MIGRATION_ORDER.md order:
--
--   #25  20261017_001_lucky_draw_batches_and_zsm_rules.up.sql
--   #26  20261023_add_loan_number_to_winners.sql
--   #27  20261029_001_phone_change_audits.up.sql
--   #29  20261102_001_zsm_independent_prize_inventory.up.sql   (TABLE ONLY, see note)
--   #30  20261117_001_retailer_agreement_acceptance.up.sql
--   #31  20261202_001_phase3_draw_proofs_and_revert_history.up.sql
--   +    draw_revert_audit_logs (until now created lazily by ensureDrawRevertSchema)
--   #32  20261203_001_winner_notifications_pending.up.sql
--   #33  20261203_002_winners_unique_customer.up.sql (with duplicate pre-check)
--   #34  20261203_003_winners_hierarchy_snapshot.up.sql
--   +    admins.pin VARCHAR(20) -> VARCHAR(255) (needed by hash-admin-passwords
--        BEFORE the app starts; the app's seedDB would only do it at startup)
--
-- Already present in production (verified against the dump, NOT included):
--   #01-#24 and #28 (every index/column they add already exists; #28's
--   customer_coupons backfill has 0 rows to fix).
--
-- NOT included on purpose:
--   * #29 seed rows for zsm_prize_inventory and its prizes.total_quantity
--     updates. ZSM 472 is loaded separately (scripts/import-zsm-allocation.cjs,
--     or release/allocation_zsm472.sql as a fallback). ZSM 589 allocation is
--     PENDING BUSINESS APPROVAL; the doubled prizes.total_quantity values from
--     #29 only make sense once 589 is allocated.
--
-- Rules:
--   * Idempotent: every DDL is guarded by an information_schema check or
--     CREATE TABLE IF NOT EXISTS; running the file twice changes nothing.
--   * No DROP of data tables, no TRUNCATE, no DELETE. Only additive DDL and
--     backfills of the new (empty) columns.
--   * No stored procedures (no CREATE ROUTINE privilege needed).
--   * Aborts with a clear error BEFORE changing anything if `winners` has
--     duplicate customer_id values (UNIQUE uq_winners_customer would fail).
--
-- Run (stops at the first error):
--   mysql -h <host> -u <user> -p <database> < deploy_migrations.sql
-- ============================================================================

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;
SET @dl_old_fk := @@FOREIGN_KEY_CHECKS;

-- ----------------------------------------------------------------------------
-- PRE-FLIGHT: one win per customer.
-- If this fails with
--   "Table '<db>.ABORT_winners_has_duplicate_customer_ids__see_DEPLOY_STEPS' doesn't exist"
-- then `winners` holds the same customer_id more than once. Nothing has been
-- changed yet. List them with:
--   SELECT customer_id, COUNT(*) FROM winners GROUP BY customer_id HAVING COUNT(*) > 1;
-- Resolve them with the business (revert duplicates via the admin UI) and re-run.
-- ----------------------------------------------------------------------------
SET @dl_dup_customers := (
  SELECT COUNT(*) FROM (
    SELECT customer_id FROM `winners` GROUP BY customer_id HAVING COUNT(*) > 1
  ) dl_d
);
SET @dl_sql := IF(@dl_dup_customers = 0,
  'SELECT ''PRE-FLIGHT OK: no duplicate customer_id in winners'' AS deploy_status',
  'SELECT * FROM `ABORT_winners_has_duplicate_customer_ids__see_DEPLOY_STEPS`');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

SET FOREIGN_KEY_CHECKS = 0;

-- ============================================================================
-- #25  20261017_001_lucky_draw_batches_and_zsm_rules.up.sql
--      zsm_draw_rules, draw_batches, winners.batch_id/reveal_order,
--      draw_audits.reason, draw rule seeds (472 + 589 rule definitions)
-- ============================================================================
CREATE TABLE IF NOT EXISTS `zsm_draw_rules` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `zsm_id` INT NOT NULL,
  `tier_level` ENUM('BSM', 'ASM', 'RSM', 'ZSM') NOT NULL DEFAULT 'BSM',
  `min_coupons` INT NOT NULL DEFAULT 0,
  `max_coupons` INT NULL,
  `condition_name` VARCHAR(100) NOT NULL,
  `total_gifts` INT NOT NULL,
  `gift_breakdown` JSON NOT NULL,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_zsm_rule_threshold` (`zsm_id`, `tier_level`, `min_coupons`),
  KEY `idx_zsm_draw_rules_lookup` (`zsm_id`, `tier_level`, `min_coupons`),
  CONSTRAINT `fk_zsm_draw_rules_zsm` FOREIGN KEY (`zsm_id`) REFERENCES `hierarchy_users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- status already includes REVERTED here (#31 would add it otherwise)
CREATE TABLE IF NOT EXISTS `draw_batches` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `batch_id` VARCHAR(100) NOT NULL,
  `draw_level` ENUM('BSM', 'ASM', 'RSM', 'ZSM') NOT NULL,
  `zsm_id` INT NOT NULL,
  `scope_id` INT NULL,
  `scope_name` VARCHAR(150) NOT NULL,
  `rule_snapshot` JSON NULL,
  `total_coupons` INT NOT NULL DEFAULT 0,
  `eligible_customers_count` INT NOT NULL DEFAULT 0,
  `total_winners_count` INT NOT NULL DEFAULT 0,
  `revealed_winners_count` INT NOT NULL DEFAULT 0,
  `status` ENUM('IN_PROGRESS', 'COMPLETED', 'FAILED', 'REVERTED') NOT NULL DEFAULT 'IN_PROGRESS',
  `created_by_admin_id` INT NULL,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `completed_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `batch_id` (`batch_id`),
  KEY `idx_draw_batches_scope` (`draw_level`, `scope_id`, `status`),
  KEY `idx_draw_batches_zsm` (`zsm_id`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @dl_n := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_batches' AND COLUMN_NAME = 'rule_snapshot');
SET @dl_sql := IF(@dl_n = 0,
  'ALTER TABLE `draw_batches` ADD COLUMN `rule_snapshot` JSON NULL AFTER `scope_name`',
  'SELECT ''skip: draw_batches.rule_snapshot exists'' AS deploy_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

SET @dl_n := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'winners' AND COLUMN_NAME = 'batch_id');
SET @dl_sql := IF(@dl_n = 0,
  'ALTER TABLE `winners` ADD COLUMN `batch_id` VARCHAR(100) NULL AFTER `draw_audit_id`, ADD COLUMN `reveal_order` INT NULL AFTER `batch_id`',
  'SELECT ''skip: winners.batch_id exists'' AS deploy_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

SET @dl_n := (SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'winners' AND INDEX_NAME = 'idx_winners_batch');
SET @dl_sql := IF(@dl_n = 0,
  'ALTER TABLE `winners` ADD INDEX `idx_winners_batch` (`batch_id`, `reveal_order`)',
  'SELECT ''skip: idx_winners_batch exists'' AS deploy_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

SET @dl_n := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_audits' AND COLUMN_NAME = 'reason');
SET @dl_sql := IF(@dl_n = 0,
  'ALTER TABLE `draw_audits` ADD COLUMN `reason` TEXT NULL AFTER `execution_time_ms`',
  'SELECT ''skip: draw_audits.reason exists'' AS deploy_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

-- Draw RULE definitions (thresholds / gift composition per draw), verbatim from #25.
-- These are configuration, not prize stock: a ZSM can only draw prizes it has
-- rows for in zsm_prize_inventory (589 has none until its allocation is approved).
-- Seeded only where missing (see staging note below).
-- Rows are staged in a session-only TEMPORARY table and copied only where the
-- (zsm_id, tier_level, min_coupons) rule is missing. Re-runs insert nothing and
-- do not consume AUTO_INCREMENT values; rules already present (or edited later
-- in production) are never overwritten.
CREATE TEMPORARY TABLE IF NOT EXISTS `dl_seed_rules` (
  `seq` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `zsm_id` INT NOT NULL,
  `tier_level` VARCHAR(10) NOT NULL,
  `min_coupons` INT NOT NULL,
  `max_coupons` INT NULL,
  `condition_name` VARCHAR(100) NOT NULL,
  `total_gifts` INT NOT NULL,
  `gift_breakdown` LONGTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed for ZSM 1 (id: 472)
INSERT INTO `dl_seed_rules` (`zsm_id`, `tier_level`, `min_coupons`, `max_coupons`, `condition_name`, `total_gifts`, `gift_breakdown`)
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
;

-- Seed Confirmed Rules for ZSM 2 (Praveen mishra, id: 589)
-- Follows identical intermediate thresholds (250, 500, 1000) as ZSM 1; final threshold is 2,000 coupons (141 gifts)
INSERT INTO `dl_seed_rules` (`zsm_id`, `tier_level`, `min_coupons`, `max_coupons`, `condition_name`, `total_gifts`, `gift_breakdown`)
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
;

-- 5. Seed Hierarchy Level Rules:
-- ASM Level (Gold): Honda Activa (Prize 70, 1 per ASM draw)
INSERT INTO `dl_seed_rules` (`zsm_id`, `tier_level`, `min_coupons`, `max_coupons`, `condition_name`, `total_gifts`, `gift_breakdown`)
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
;

INSERT INTO `zsm_draw_rules` (`zsm_id`, `tier_level`, `min_coupons`, `max_coupons`, `condition_name`, `total_gifts`, `gift_breakdown`)
SELECT s.`zsm_id`, s.`tier_level`, s.`min_coupons`, s.`max_coupons`, s.`condition_name`, s.`total_gifts`, s.`gift_breakdown`
FROM `dl_seed_rules` s
WHERE NOT EXISTS (
  SELECT 1 FROM `zsm_draw_rules` r
  WHERE r.`zsm_id` = s.`zsm_id` AND r.`tier_level` = s.`tier_level` AND r.`min_coupons` = s.`min_coupons`
)
ORDER BY s.`seq`;

-- session-only staging table created above (not a data table)
DROP TEMPORARY TABLE IF EXISTS `dl_seed_rules`;

-- ============================================================================
-- #26  20261023_add_loan_number_to_winners.sql
--      winners.loan_number + backfill + idx_winners_loan_number
-- ============================================================================
SET @dl_n := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'winners' AND COLUMN_NAME = 'loan_number');
SET @dl_sql := IF(@dl_n = 0,
  'ALTER TABLE `winners` ADD COLUMN `loan_number` VARCHAR(100) NULL AFTER `coupon_id`',
  'SELECT ''skip: winners.loan_number exists'' AS deploy_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

-- Backfill (only rows still empty; 0 rows on the current production data)
UPDATE `winners` w
JOIN `customers` c ON w.customer_id = c.id
LEFT JOIN `customer_coupons` cc ON w.coupon_id = cc.coupon_id
SET w.loan_number = COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), ''))
WHERE (w.loan_number IS NULL OR TRIM(w.loan_number) = '')
  AND COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IS NOT NULL;

SET @dl_n := (SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'winners' AND INDEX_NAME = 'idx_winners_loan_number');
SET @dl_sql := IF(@dl_n = 0,
  'ALTER TABLE `winners` ADD INDEX `idx_winners_loan_number` (`loan_number`)',
  'SELECT ''skip: idx_winners_loan_number exists'' AS deploy_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

-- ============================================================================
-- #27  20261029_001_phone_change_audits.up.sql
-- ============================================================================
CREATE TABLE IF NOT EXISTS `phone_change_audits` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `target_type` ENUM('RETAILER', 'HIERARCHY_USER', 'ADMIN') NOT NULL,
  `target_id` INT NOT NULL,
  `target_name` VARCHAR(255) NULL,
  `previous_phone` VARCHAR(20) NOT NULL,
  `new_phone` VARCHAR(20) NOT NULL,
  `changed_by_type` ENUM('ADMIN') NOT NULL DEFAULT 'ADMIN',
  `changed_by_id` INT NOT NULL,
  `changed_by_name` VARCHAR(255) NULL,
  `reason` VARCHAR(500) NOT NULL,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_target` (`target_type`, `target_id`),
  INDEX `idx_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- #29  20261102_001_zsm_independent_prize_inventory.up.sql  (TABLE ONLY)
--      Seeds and prizes.total_quantity updates intentionally left out:
--      ZSM 472 -> import-zsm-allocation.cjs / allocation_zsm472.sql
--      ZSM 589 -> pending business approval
-- ============================================================================
CREATE TABLE IF NOT EXISTS `zsm_prize_inventory` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `zsm_id` INT NOT NULL,
  `prize_id` INT NOT NULL,
  `allocated_quantity` INT NOT NULL DEFAULT 0,
  `drawn_quantity` INT NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_zsm_prize_inv` (`zsm_id`, `prize_id`),
  KEY `idx_zsm_prize_inv_lookup` (`zsm_id`, `prize_id`),
  KEY `fk_zsm_prize_inv_prize` (`prize_id`),
  CONSTRAINT `fk_zsm_prize_inv_zsm` FOREIGN KEY (`zsm_id`) REFERENCES `hierarchy_users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_zsm_prize_inv_prize` FOREIGN KEY (`prize_id`) REFERENCES `prizes` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- #30  20261117_001_retailer_agreement_acceptance.up.sql
-- ============================================================================
SET @dl_n := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'retailers' AND COLUMN_NAME = 'agreement_accepted_at');
SET @dl_sql := IF(@dl_n = 0,
  'ALTER TABLE `retailers` ADD COLUMN `agreement_accepted_at` TIMESTAMP NULL DEFAULT NULL AFTER `payment_status`',
  'SELECT ''skip: retailers.agreement_accepted_at exists'' AS deploy_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

SET @dl_n := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'retailers' AND COLUMN_NAME = 'agreement_version');
SET @dl_sql := IF(@dl_n = 0,
  'ALTER TABLE `retailers` ADD COLUMN `agreement_version` VARCHAR(50) NULL DEFAULT NULL AFTER `agreement_accepted_at`',
  'SELECT ''skip: retailers.agreement_version exists'' AS deploy_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

-- ============================================================================
-- #31  20261202_001_phase3_draw_proofs_and_revert_history.up.sql
--      draw_batch_proofs, draw_batches REVERTED + revert columns, winners_reverted
-- ============================================================================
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

-- ENUM change only when REVERTED is missing (unconditional MODIFY would rebuild the table)
SET @dl_n := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_batches' AND COLUMN_NAME = 'status'
    AND COLUMN_TYPE LIKE '%''REVERTED''%');
SET @dl_sql := IF(@dl_n = 0,
  'ALTER TABLE `draw_batches` MODIFY COLUMN `status` ENUM(''IN_PROGRESS'',''COMPLETED'',''FAILED'',''REVERTED'') NOT NULL DEFAULT ''IN_PROGRESS''',
  'SELECT ''skip: draw_batches.status has REVERTED'' AS deploy_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

SET @dl_n := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_batches' AND COLUMN_NAME = 'reverted_at');
SET @dl_sql := IF(@dl_n = 0,
  'ALTER TABLE `draw_batches` ADD COLUMN `reverted_at` TIMESTAMP NULL DEFAULT NULL AFTER `completed_at`',
  'SELECT ''skip: draw_batches.reverted_at exists'' AS deploy_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

SET @dl_n := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_batches' AND COLUMN_NAME = 'reverted_by_admin_id');
SET @dl_sql := IF(@dl_n = 0,
  'ALTER TABLE `draw_batches` ADD COLUMN `reverted_by_admin_id` INT NULL DEFAULT NULL AFTER `reverted_at`',
  'SELECT ''skip: draw_batches.reverted_by_admin_id exists'' AS deploy_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

SET @dl_n := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_batches' AND COLUMN_NAME = 'revert_reason');
SET @dl_sql := IF(@dl_n = 0,
  'ALTER TABLE `draw_batches` ADD COLUMN `revert_reason` TEXT NULL AFTER `reverted_by_admin_id`',
  'SELECT ''skip: draw_batches.revert_reason exists'' AS deploy_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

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

-- ============================================================================
-- +    draw_revert_audit_logs (same definition as ensureDrawRevertSchema in
--      src/server/luckyDrawService.ts; created here so it exists up front)
-- ============================================================================
CREATE TABLE IF NOT EXISTS `draw_revert_audit_logs` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `batch_id` VARCHAR(100) NOT NULL,
  `campaign_zsm_id` INT NOT NULL DEFAULT 0,
  `campaign_name` VARCHAR(255) NOT NULL DEFAULT '',
  `draw_level` VARCHAR(20) NOT NULL,
  `scope_id` INT NOT NULL DEFAULT 0,
  `scope_name` VARCHAR(255) NOT NULL DEFAULT '',
  `revert_scope` ENUM('BATCH','LOCATION','LEVEL') NOT NULL DEFAULT 'BATCH',
  `admin_id` INT NOT NULL DEFAULT 1,
  `admin_name` VARCHAR(150) NOT NULL DEFAULT 'Super Admin',
  `ip_address` VARCHAR(45) NOT NULL DEFAULT '127.0.0.1',
  `reason` TEXT NULL,
  `revert_result` ENUM('SUCCESS','FAILED') NOT NULL DEFAULT 'SUCCESS',
  `affected_winners_count` INT NOT NULL DEFAULT 0,
  `affected_allocations_count` INT NOT NULL DEFAULT 0,
  `affected_winner_ids_json` JSON NULL,
  `affected_allocation_ids_json` JSON NULL,
  `archived_winners_json` LONGTEXT NULL,
  `error_message` TEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_batch` (`batch_id`),
  INDEX `idx_campaign_level` (`campaign_zsm_id`, `draw_level`),
  INDEX `idx_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- #32  20261203_001_winner_notifications_pending.up.sql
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

-- ============================================================================
-- #33  20261203_002_winners_unique_customer.up.sql
--      Re-checks duplicates right before the ALTER (same abort as PRE-FLIGHT).
-- ============================================================================
SET @dl_dup_customers := (
  SELECT COUNT(*) FROM (
    SELECT customer_id FROM `winners` GROUP BY customer_id HAVING COUNT(*) > 1
  ) dl_d
);
SET @dl_n := (SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'winners' AND INDEX_NAME = 'uq_winners_customer');
SET @dl_sql := IF(@dl_n > 0,
  'SELECT ''skip: uq_winners_customer exists'' AS deploy_status',
  IF(@dl_dup_customers > 0,
    'SELECT * FROM `ABORT_winners_has_duplicate_customer_ids__see_DEPLOY_STEPS`',
    'ALTER TABLE `winners` ADD UNIQUE KEY `uq_winners_customer` (`customer_id`)'));
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

-- ============================================================================
-- #34  20261203_003_winners_hierarchy_snapshot.up.sql
--      Hierarchy snapshot columns on winners + winners_reverted, index, backfill.
--      (Original uses a temporary stored procedure; here plain guarded ALTERs.)
-- ============================================================================
SET @dl_sql := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE `winners` ADD COLUMN `location_id` INT NULL DEFAULT NULL, ADD COLUMN `bsm_id` INT NULL DEFAULT NULL, ADD COLUMN `asm_id` INT NULL DEFAULT NULL, ADD COLUMN `rsm_id` INT NULL DEFAULT NULL, ADD COLUMN `zsm_id` INT NULL DEFAULT NULL, ADD COLUMN `reference_coupon_ids` TEXT NULL DEFAULT NULL',
  'SELECT ''skip: winners hierarchy columns exist'' AS deploy_status')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'winners'
    AND COLUMN_NAME IN ('location_id','bsm_id','asm_id','rsm_id','zsm_id','reference_coupon_ids'));
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

SET @dl_sql := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE `winners_reverted` ADD COLUMN `location_id` INT NULL DEFAULT NULL, ADD COLUMN `bsm_id` INT NULL DEFAULT NULL, ADD COLUMN `asm_id` INT NULL DEFAULT NULL, ADD COLUMN `rsm_id` INT NULL DEFAULT NULL, ADD COLUMN `zsm_id` INT NULL DEFAULT NULL, ADD COLUMN `reference_coupon_ids` TEXT NULL DEFAULT NULL',
  'SELECT ''skip: winners_reverted hierarchy columns exist'' AS deploy_status')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'winners_reverted'
    AND COLUMN_NAME IN ('location_id','bsm_id','asm_id','rsm_id','zsm_id','reference_coupon_ids'));
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

-- Safety net: a half-applied earlier run (some but not all 6 columns) is not
-- handled by the all-or-nothing ALTERs above; stop loudly instead of guessing.
SET @dl_sql := (SELECT IF(COUNT(*) IN (0, 12),
  'SELECT ''OK: hierarchy snapshot columns complete'' AS deploy_status',
  'SELECT * FROM `ABORT_partial_hierarchy_columns_on_winners__add_missing_ones_manually`')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('winners','winners_reverted')
    AND COLUMN_NAME IN ('location_id','bsm_id','asm_id','rsm_id','zsm_id','reference_coupon_ids'));
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

SET @dl_n := (SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'winners' AND INDEX_NAME = 'idx_winners_hierarchy');
SET @dl_sql := IF(@dl_n = 0,
  'ALTER TABLE `winners` ADD INDEX `idx_winners_hierarchy` (`zsm_id`, `rsm_id`, `asm_id`, `bsm_id`, `location_id`)',
  'SELECT ''skip: idx_winners_hierarchy exists'' AS deploy_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

-- Backfills (only rows whose snapshot is still empty; 0 rows on current production data)
UPDATE `winners` w
JOIN `retailers` r ON r.id = w.retailer_id
LEFT JOIN `hierarchy_users` b ON b.id = r.bsm_id
SET w.location_id = r.location_id,
    w.bsm_id = r.bsm_id,
    w.asm_id = NULLIF(SUBSTRING_INDEX(SUBSTRING_INDEX(b.path, '/', 4), '/', -1), '') + 0,
    w.rsm_id = NULLIF(SUBSTRING_INDEX(SUBSTRING_INDEX(b.path, '/', 3), '/', -1), '') + 0,
    w.zsm_id = NULLIF(SUBSTRING_INDEX(SUBSTRING_INDEX(b.path, '/', 2), '/', -1), '') + 0
WHERE w.location_id IS NULL AND w.bsm_id IS NULL AND w.zsm_id IS NULL;

UPDATE `winners_reverted` w
JOIN `retailers` r ON r.id = w.retailer_id
LEFT JOIN `hierarchy_users` b ON b.id = r.bsm_id
SET w.location_id = r.location_id,
    w.bsm_id = r.bsm_id,
    w.asm_id = NULLIF(SUBSTRING_INDEX(SUBSTRING_INDEX(b.path, '/', 4), '/', -1), '') + 0,
    w.rsm_id = NULLIF(SUBSTRING_INDEX(SUBSTRING_INDEX(b.path, '/', 3), '/', -1), '') + 0,
    w.zsm_id = NULLIF(SUBSTRING_INDEX(SUBSTRING_INDEX(b.path, '/', 2), '/', -1), '') + 0
WHERE w.location_id IS NULL AND w.bsm_id IS NULL AND w.zsm_id IS NULL;

UPDATE `winners` SET reference_coupon_ids = coupon_id WHERE reference_coupon_ids IS NULL;
UPDATE `winners_reverted` SET reference_coupon_ids = coupon_id WHERE reference_coupon_ids IS NULL;

-- ============================================================================
-- +    admins.pin VARCHAR(20) -> VARCHAR(255) so bcrypt hashes (60 chars) fit.
--      Same change seedDB() makes at startup; done here so
--      hash-admin-passwords.cjs can run before the app starts.
-- ============================================================================
SET @dl_n := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'admins' AND COLUMN_NAME = 'pin'
    AND CHARACTER_MAXIMUM_LENGTH < 255);
SET @dl_sql := IF(@dl_n > 0,
  'ALTER TABLE `admins` MODIFY COLUMN `pin` VARCHAR(255) NULL',
  'SELECT ''skip: admins.pin already VARCHAR(255)'' AS deploy_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

SET FOREIGN_KEY_CHECKS = @dl_old_fk;

SELECT 'deploy_migrations.sql finished' AS deploy_status;
