-- ============================================================================
-- Migration: 20261203_003_winners_hierarchy_snapshot.up.sql
-- Project: Dhanlakshmi Mahaevents
-- Description (DRAW_RULES.md §6):
--   Freeze the winner's hierarchy at draw time so later re-mapping of retailers/BSMs
--   never changes who a historical winner "belonged" to.
--   Adds location_id, bsm_id, asm_id, rsm_id, zsm_id to `winners` and `winners_reverted`,
--   plus reference_coupon_ids (all coupon ids of the winning loan, audit only).
--   Backfills existing rows from the retailer's current mapping and the BSM's path
--   (/zsm/rsm/asm/bsm/).
-- Safety: Idempotent (each column/index added only if missing). Additive only.
-- ============================================================================

DROP PROCEDURE IF EXISTS `dl_add_col_if_missing`;
DELIMITER $$
CREATE PROCEDURE `dl_add_col_if_missing`(IN tbl VARCHAR(64), IN col VARCHAR(64), IN ddl TEXT)
BEGIN
  IF (SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl AND COLUMN_NAME = col) = 0 THEN
    SET @dl_sql := CONCAT('ALTER TABLE `', tbl, '` ADD COLUMN ', ddl);
    PREPARE dl_stmt FROM @dl_sql;
    EXECUTE dl_stmt;
    DEALLOCATE PREPARE dl_stmt;
  END IF;
END$$
DELIMITER ;

CALL dl_add_col_if_missing('winners', 'location_id', '`location_id` INT NULL DEFAULT NULL');
CALL dl_add_col_if_missing('winners', 'bsm_id', '`bsm_id` INT NULL DEFAULT NULL');
CALL dl_add_col_if_missing('winners', 'asm_id', '`asm_id` INT NULL DEFAULT NULL');
CALL dl_add_col_if_missing('winners', 'rsm_id', '`rsm_id` INT NULL DEFAULT NULL');
CALL dl_add_col_if_missing('winners', 'zsm_id', '`zsm_id` INT NULL DEFAULT NULL');
CALL dl_add_col_if_missing('winners', 'reference_coupon_ids', '`reference_coupon_ids` TEXT NULL DEFAULT NULL');

CALL dl_add_col_if_missing('winners_reverted', 'location_id', '`location_id` INT NULL DEFAULT NULL');
CALL dl_add_col_if_missing('winners_reverted', 'bsm_id', '`bsm_id` INT NULL DEFAULT NULL');
CALL dl_add_col_if_missing('winners_reverted', 'asm_id', '`asm_id` INT NULL DEFAULT NULL');
CALL dl_add_col_if_missing('winners_reverted', 'rsm_id', '`rsm_id` INT NULL DEFAULT NULL');
CALL dl_add_col_if_missing('winners_reverted', 'zsm_id', '`zsm_id` INT NULL DEFAULT NULL');
CALL dl_add_col_if_missing('winners_reverted', 'reference_coupon_ids', '`reference_coupon_ids` TEXT NULL DEFAULT NULL');

DROP PROCEDURE IF EXISTS `dl_add_col_if_missing`;

-- Index for hierarchy-based winner reports
SET @hasIdxWinnersHier := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'winners' AND INDEX_NAME = 'idx_winners_hierarchy'
);
SET @sqlIdxWinnersHier := IF(@hasIdxWinnersHier = 0,
  'ALTER TABLE `winners` ADD INDEX `idx_winners_hierarchy` (`zsm_id`, `rsm_id`, `asm_id`, `bsm_id`, `location_id`)',
  'SELECT 1');
PREPARE stmtIdxWinnersHier FROM @sqlIdxWinnersHier;
EXECUTE stmtIdxWinnersHier;
DEALLOCATE PREPARE stmtIdxWinnersHier;

-- Backfill existing rows (only where the snapshot is still empty)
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
