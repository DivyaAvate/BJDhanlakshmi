-- Rollback: 20261203_003_winners_hierarchy_snapshot
-- Drops the hierarchy snapshot columns (winner rows themselves are kept).
DROP PROCEDURE IF EXISTS `dl_drop_col_if_exists`;
DELIMITER $$
CREATE PROCEDURE `dl_drop_col_if_exists`(IN tbl VARCHAR(64), IN col VARCHAR(64))
BEGIN
  IF (SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl AND COLUMN_NAME = col) > 0 THEN
    SET @dl_sql := CONCAT('ALTER TABLE `', tbl, '` DROP COLUMN `', col, '`');
    PREPARE dl_stmt FROM @dl_sql;
    EXECUTE dl_stmt;
    DEALLOCATE PREPARE dl_stmt;
  END IF;
END$$
DELIMITER ;

SET @hasIdxWinnersHier := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'winners' AND INDEX_NAME = 'idx_winners_hierarchy'
);
SET @sqlDropIdxWinnersHier := IF(@hasIdxWinnersHier = 1, 'ALTER TABLE `winners` DROP INDEX `idx_winners_hierarchy`', 'SELECT 1');
PREPARE stmtDropIdxWinnersHier FROM @sqlDropIdxWinnersHier;
EXECUTE stmtDropIdxWinnersHier;
DEALLOCATE PREPARE stmtDropIdxWinnersHier;

CALL dl_drop_col_if_exists('winners', 'reference_coupon_ids');
CALL dl_drop_col_if_exists('winners', 'zsm_id');
CALL dl_drop_col_if_exists('winners', 'rsm_id');
CALL dl_drop_col_if_exists('winners', 'asm_id');
CALL dl_drop_col_if_exists('winners', 'bsm_id');
CALL dl_drop_col_if_exists('winners', 'location_id');
CALL dl_drop_col_if_exists('winners_reverted', 'reference_coupon_ids');
CALL dl_drop_col_if_exists('winners_reverted', 'zsm_id');
CALL dl_drop_col_if_exists('winners_reverted', 'rsm_id');
CALL dl_drop_col_if_exists('winners_reverted', 'asm_id');
CALL dl_drop_col_if_exists('winners_reverted', 'bsm_id');
CALL dl_drop_col_if_exists('winners_reverted', 'location_id');
DROP PROCEDURE IF EXISTS `dl_drop_col_if_exists`;
