-- ============================================================================
-- Migration: 20261202_001_phase3_draw_proofs_and_revert_history.down.sql
-- Rollback for Phase 3 verifiable draw proofs and winners_reverted history
-- ============================================================================

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `draw_batch_proofs`;
DROP TABLE IF EXISTS `winners_reverted`;

SET @hasRevertReason := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_batches' AND COLUMN_NAME = 'revert_reason'
);
SET @sqlDropRevertReason := IF(
  @hasRevertReason > 0,
  'ALTER TABLE `draw_batches` DROP COLUMN `revert_reason`',
  'SELECT 1'
);
PREPARE stmtDropRevertReason FROM @sqlDropRevertReason;
EXECUTE stmtDropRevertReason;
DEALLOCATE PREPARE stmtDropRevertReason;

SET @hasRevertedBy := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_batches' AND COLUMN_NAME = 'reverted_by_admin_id'
);
SET @sqlDropRevertedBy := IF(
  @hasRevertedBy > 0,
  'ALTER TABLE `draw_batches` DROP COLUMN `reverted_by_admin_id`',
  'SELECT 1'
);
PREPARE stmtDropRevertedBy FROM @sqlDropRevertedBy;
EXECUTE stmtDropRevertedBy;
DEALLOCATE PREPARE stmtDropRevertedBy;

SET @hasRevertedAt := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_batches' AND COLUMN_NAME = 'reverted_at'
);
SET @sqlDropRevertedAt := IF(
  @hasRevertedAt > 0,
  'ALTER TABLE `draw_batches` DROP COLUMN `reverted_at`',
  'SELECT 1'
);
PREPARE stmtDropRevertedAt FROM @sqlDropRevertedAt;
EXECUTE stmtDropRevertedAt;
DEALLOCATE PREPARE stmtDropRevertedAt;

SET FOREIGN_KEY_CHECKS = 1;
