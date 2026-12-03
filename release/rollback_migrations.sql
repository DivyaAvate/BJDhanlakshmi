-- ============================================================================
-- release/rollback_migrations.sql
-- Reverses release/deploy_migrations.sql, in REVERSE order.
--
-- PREFERRED ROLLBACK = restore the full database backup taken in DEPLOY_STEPS
-- step 2. Use this file only to undo the schema change shortly after deploy,
-- before the new release has been used for draws.
--
-- DATA LOSS per section (marked [DATA LOSS] below):
--   #34 winners/winners_reverted hierarchy snapshot columns  -> snapshot values lost
--   #33 uq_winners_customer                                  -> none (index only)
--   #32 winner_notifications_pending                          -> queued/blocked winner messages lost
--   +   draw_revert_audit_logs                                -> revert audit trail lost
--   #31 winners_reverted, draw_batch_proofs, draw_batches revert columns
--                                                             -> reverted-winner archive, draw proofs, revert metadata lost
--   #30 retailers.agreement_accepted_at / agreement_version   -> retailer agreement acceptance records lost
--   #29 zsm_prize_inventory                                   -> ZSM prize allocations + drawn counts lost
--   #27 phone_change_audits                                   -> phone-change audit trail lost
--   #26 winners.loan_number                                   -> winner loan numbers lost
--   #25 zsm_draw_rules, draw_batches, winners.batch_id/reveal_order, draw_audits.reason
--                                                             -> draw rules, batch history, reveal order, revert reasons lost
--
-- Deliberately NOT reversed:
--   * admins.pin stays VARCHAR(255): shrinking it would truncate bcrypt hashes
--     and lock admins out. The old app works with the wider column.
--   * draw_batches.status ENUM: the whole draw_batches table is dropped in #25.
--   * winners ROWS are never deleted by this file. Winners created by the new
--     release stay in `winners` (without batch/loan/hierarchy columns).
--
-- SAFETY GUARD: aborts before changing anything if any draw batch exists
-- (the new release has been used for draws). To roll back anyway, run
--   SET @dl_force_rollback = 1;
-- in the SAME session first, e.g.
--   mysql ... <db> -e "SET @dl_force_rollback = 1; SOURCE rollback_migrations.sql;"
-- Export the tables listed above first if their contents matter.
-- ============================================================================

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;
SET @dl_old_fk := @@FOREIGN_KEY_CHECKS;

SET @dl_has_batches := (SELECT COUNT(*) FROM information_schema.TABLES
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_batches');
SET @dl_sql := IF(@dl_has_batches = 0, 'SELECT 0 INTO @dl_batch_rows', 'SELECT COUNT(*) INTO @dl_batch_rows FROM `draw_batches`');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;
SET @dl_sql := IF(@dl_batch_rows = 0 OR COALESCE(@dl_force_rollback, 0) = 1,
  'SELECT CONCAT(''ROLLBACK GUARD OK: draw_batches rows = '', @dl_batch_rows) AS rollback_status',
  'SELECT * FROM `ABORT_draws_exist__restore_backup_or_SET_dl_force_rollback_1`');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

SET FOREIGN_KEY_CHECKS = 0;

-- ============================================================================
-- #34  winners_hierarchy_snapshot  [DATA LOSS: hierarchy snapshot columns]
-- ============================================================================
SET @dl_n := (SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'winners' AND INDEX_NAME = 'idx_winners_hierarchy');
SET @dl_sql := IF(@dl_n > 0, 'ALTER TABLE `winners` DROP INDEX `idx_winners_hierarchy`', 'SELECT ''skip: idx_winners_hierarchy absent'' AS rollback_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

SET @dl_sql := (SELECT IF(COUNT(*) = 6,
  'ALTER TABLE `winners` DROP COLUMN `reference_coupon_ids`, DROP COLUMN `zsm_id`, DROP COLUMN `rsm_id`, DROP COLUMN `asm_id`, DROP COLUMN `bsm_id`, DROP COLUMN `location_id`',
  'SELECT ''skip: winners hierarchy columns not all present'' AS rollback_status')
  FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'winners'
    AND COLUMN_NAME IN ('location_id','bsm_id','asm_id','rsm_id','zsm_id','reference_coupon_ids'));
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;
-- (winners_reverted columns go away with the table in #31)

-- ============================================================================
-- #33  winners_unique_customer  (index only, no data loss)
-- ============================================================================
SET @dl_n := (SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'winners' AND INDEX_NAME = 'uq_winners_customer');
SET @dl_sql := IF(@dl_n > 0, 'ALTER TABLE `winners` DROP INDEX `uq_winners_customer`', 'SELECT ''skip: uq_winners_customer absent'' AS rollback_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

-- ============================================================================
-- #32  winner_notifications_pending  [DATA LOSS: queued winner messages]
-- ============================================================================
DROP TABLE IF EXISTS `winner_notifications_pending`;

-- ============================================================================
-- +    draw_revert_audit_logs  [DATA LOSS: revert audit trail]
-- ============================================================================
DROP TABLE IF EXISTS `draw_revert_audit_logs`;

-- ============================================================================
-- #31  phase3 draw proofs + revert history  [DATA LOSS: proofs, reverted winners]
--      (draw_batches revert columns go away with draw_batches in #25)
-- ============================================================================
DROP TABLE IF EXISTS `winners_reverted`;
DROP TABLE IF EXISTS `draw_batch_proofs`;

-- ============================================================================
-- #30  retailer_agreement_acceptance  [DATA LOSS: acceptance records]
-- ============================================================================
SET @dl_n := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'retailers' AND COLUMN_NAME = 'agreement_version');
SET @dl_sql := IF(@dl_n > 0, 'ALTER TABLE `retailers` DROP COLUMN `agreement_version`', 'SELECT ''skip: retailers.agreement_version absent'' AS rollback_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

SET @dl_n := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'retailers' AND COLUMN_NAME = 'agreement_accepted_at');
SET @dl_sql := IF(@dl_n > 0, 'ALTER TABLE `retailers` DROP COLUMN `agreement_accepted_at`', 'SELECT ''skip: retailers.agreement_accepted_at absent'' AS rollback_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

-- ============================================================================
-- #29  zsm_prize_inventory  [DATA LOSS: ZSM allocations and drawn counts]
--      prizes.total_quantity is NOT touched (deploy did not change it).
-- ============================================================================
DROP TABLE IF EXISTS `zsm_prize_inventory`;

-- ============================================================================
-- #27  phone_change_audits  [DATA LOSS: audit trail]
-- ============================================================================
DROP TABLE IF EXISTS `phone_change_audits`;

-- ============================================================================
-- #26  winners.loan_number  [DATA LOSS: winner loan numbers]
-- ============================================================================
SET @dl_n := (SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'winners' AND INDEX_NAME = 'idx_winners_loan_number');
SET @dl_sql := IF(@dl_n > 0, 'ALTER TABLE `winners` DROP INDEX `idx_winners_loan_number`', 'SELECT ''skip: idx_winners_loan_number absent'' AS rollback_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

SET @dl_n := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'winners' AND COLUMN_NAME = 'loan_number');
SET @dl_sql := IF(@dl_n > 0, 'ALTER TABLE `winners` DROP COLUMN `loan_number`', 'SELECT ''skip: winners.loan_number absent'' AS rollback_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

-- ============================================================================
-- #25  lucky_draw_batches_and_zsm_rules  [DATA LOSS: rules, batch history,
--      winners reveal order, draw_audits.reason]
-- ============================================================================
SET @dl_n := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_audits' AND COLUMN_NAME = 'reason');
SET @dl_sql := IF(@dl_n > 0, 'ALTER TABLE `draw_audits` DROP COLUMN `reason`', 'SELECT ''skip: draw_audits.reason absent'' AS rollback_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

SET @dl_n := (SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'winners' AND INDEX_NAME = 'idx_winners_batch');
SET @dl_sql := IF(@dl_n > 0, 'ALTER TABLE `winners` DROP INDEX `idx_winners_batch`', 'SELECT ''skip: idx_winners_batch absent'' AS rollback_status');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

SET @dl_sql := (SELECT IF(COUNT(*) = 2,
  'ALTER TABLE `winners` DROP COLUMN `reveal_order`, DROP COLUMN `batch_id`',
  'SELECT ''skip: winners.batch_id/reveal_order not both present'' AS rollback_status')
  FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'winners'
    AND COLUMN_NAME IN ('batch_id','reveal_order'));
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

DROP TABLE IF EXISTS `draw_batches`;
DROP TABLE IF EXISTS `zsm_draw_rules`;

SET FOREIGN_KEY_CHECKS = @dl_old_fk;

SELECT 'rollback_migrations.sql finished' AS rollback_status;
