-- ============================================================================
-- Migration: 20261204_001_zsm_separate_sub_draw.down.sql
-- Reverses 20261204_001_zsm_separate_sub_draw.up.sql
--   1. Removes the "separate_draw" marker from every ZSM-tier gift_breakdown
--      (the Diamond is again ONE draw of all 117 gifts).
--   2. Drops index idx_draw_batches_sub_draw and column draw_batches.sub_draw,
--      but ONLY when no batch uses a separate draw (sub_draw <> 'MAIN').
--      If a Thar batch exists the column is kept (its history stays readable);
--      revert those batches first if the column really has to go.
-- Safety: Idempotent. No table is dropped, no row is deleted.
-- ============================================================================

-- 1. marker off (every array element)
DROP TEMPORARY TABLE IF EXISTS `dl_seq`;
CREATE TEMPORARY TABLE `dl_seq` (`i` INT NOT NULL PRIMARY KEY) ENGINE=InnoDB;
INSERT INTO `dl_seq` (`i`)
SELECT a.n + b.n * 16
FROM (SELECT 0 n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5
      UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9 UNION ALL SELECT 10
      UNION ALL SELECT 11 UNION ALL SELECT 12 UNION ALL SELECT 13 UNION ALL SELECT 14 UNION ALL SELECT 15) a
CROSS JOIN
     (SELECT 0 n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5
      UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9 UNION ALL SELECT 10
      UNION ALL SELECT 11 UNION ALL SELECT 12 UNION ALL SELECT 13 UNION ALL SELECT 14 UNION ALL SELECT 15) b;

UPDATE `zsm_draw_rules` r
JOIN `dl_seq` s ON s.i < JSON_LENGTH(r.gift_breakdown)
SET r.gift_breakdown = JSON_REMOVE(r.gift_breakdown, CONCAT('$[', s.i, '].separate_draw'))
WHERE r.tier_level = 'ZSM'
  AND JSON_EXTRACT(r.gift_breakdown, CONCAT('$[', s.i, '].separate_draw')) IS NOT NULL;

DROP TEMPORARY TABLE IF EXISTS `dl_seq`;

-- 2. column + index, only when unused
SET @dl_has_col := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_batches' AND COLUMN_NAME = 'sub_draw'
);
SET @dl_sql := IF(@dl_has_col = 1,
  'SELECT COUNT(*) INTO @dl_in_use FROM `draw_batches` WHERE `sub_draw` <> ''MAIN''',
  'SET @dl_in_use := 0');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

SET @dl_has_idx := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_batches' AND INDEX_NAME = 'idx_draw_batches_sub_draw'
);
SET @dl_sql := IF(@dl_has_idx > 0 AND @dl_in_use = 0,
  'ALTER TABLE `draw_batches` DROP INDEX `idx_draw_batches_sub_draw`',
  'SELECT ''idx_draw_batches_sub_draw kept (absent or in use)'' AS migration_note');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

SET @dl_sql := IF(@dl_has_col = 1 AND @dl_in_use = 0,
  'ALTER TABLE `draw_batches` DROP COLUMN `sub_draw`',
  'SELECT ''draw_batches.sub_draw kept (absent, or separate-draw batches exist)'' AS migration_note');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;
