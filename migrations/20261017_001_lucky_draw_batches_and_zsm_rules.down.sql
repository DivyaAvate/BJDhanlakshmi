-- ============================================================================
-- Migration Rollback: 20261017_001_lucky_draw_batches_and_zsm_rules.down.sql
-- ============================================================================

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `zsm_draw_rules`;
DROP TABLE IF EXISTS `draw_batches`;

-- Remove batch_id and reveal_order from winners if existing
SET @existWinnersBatchId := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'winners'
    AND column_name = 'batch_id'
);

SET @sqlDropWinnersBatchId := IF(
  @existWinnersBatchId > 0,
  'ALTER TABLE `winners` DROP COLUMN `batch_id`, DROP COLUMN `reveal_order`',
  'SELECT 1'
);

PREPARE stmtDropWinnersBatchId FROM @sqlDropWinnersBatchId;
EXECUTE stmtDropWinnersBatchId;
DEALLOCATE PREPARE stmtDropWinnersBatchId;

SET FOREIGN_KEY_CHECKS = 1;
