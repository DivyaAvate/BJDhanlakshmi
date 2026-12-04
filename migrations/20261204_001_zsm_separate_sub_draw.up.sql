-- ============================================================================
-- Migration: 20261204_001_zsm_separate_sub_draw.up.sql
-- Project: Dhanlakshmi Mahaevents
-- Description:
--   Diamond (ZSM level) two draws per Diamond:
--     MAIN : every Diamond gift except the Thar (116 prizes), one spin
--     THAR : the Thar alone, its own draw, unlocked only after MAIN is completed
--   1. draw_batches.sub_draw VARCHAR(20) NOT NULL DEFAULT 'MAIN' (+ lookup index).
--      Existing batches become 'MAIN' (their default) and keep working.
--   2. Marks the Thar in every ZSM-tier rule's gift_breakdown with
--      "separate_draw": "THAR" (configuration, not a hard-coded prize id in code).
--      total_gifts (117) and all allocations stay unchanged.
-- Safety: Idempotent (column/index added only if missing, the marker only where
--         absent). Additive only: no DROP, no TRUNCATE, no DELETE.
-- MariaDB 11.8 / MySQL 8 compatible. No stored procedures.
-- ============================================================================

-- 1. draw_batches.sub_draw
SET @dl_has_col := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_batches' AND COLUMN_NAME = 'sub_draw'
);
SET @dl_sql := IF(@dl_has_col = 0,
  'ALTER TABLE `draw_batches` ADD COLUMN `sub_draw` VARCHAR(20) NOT NULL DEFAULT ''MAIN'' AFTER `scope_name`',
  'SELECT ''draw_batches.sub_draw already present'' AS migration_note');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

SET @dl_has_idx := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_batches' AND INDEX_NAME = 'idx_draw_batches_sub_draw'
);
SET @dl_sql := IF(@dl_has_idx = 0,
  'ALTER TABLE `draw_batches` ADD INDEX `idx_draw_batches_sub_draw` (`zsm_id`, `draw_level`, `scope_id`, `sub_draw`, `status`)',
  'SELECT ''idx_draw_batches_sub_draw already present'' AS migration_note');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

-- 2. Thar = separate Diamond draw "THAR" (every ZSM-tier rule that contains the Thar prize)
SET @dl_thar_id := (SELECT MIN(id) FROM `prizes` WHERE LOWER(TRIM(name)) = 'thar');

-- session-only index helper 0..255 (TEMPORARY: not production data)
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
SET r.gift_breakdown = JSON_SET(r.gift_breakdown, CONCAT('$[', s.i, '].separate_draw'), 'THAR')
WHERE r.tier_level = 'ZSM'
  AND @dl_thar_id IS NOT NULL
  AND CAST(JSON_UNQUOTE(JSON_EXTRACT(r.gift_breakdown, CONCAT('$[', s.i, '].prize_id'))) AS UNSIGNED) = @dl_thar_id
  AND JSON_EXTRACT(r.gift_breakdown, CONCAT('$[', s.i, '].separate_draw')) IS NULL;

DROP TEMPORARY TABLE IF EXISTS `dl_seq`;

-- verify: one THAR-marked Thar per Diamond rule; total_gifts unchanged (117)
SELECT r.zsm_id, r.total_gifts,
       JSON_LENGTH(r.gift_breakdown) AS gift_rows,
       JSON_SEARCH(r.gift_breakdown, 'one', 'THAR', NULL, '$[*].separate_draw') AS thar_marker_path
FROM `zsm_draw_rules` r
WHERE r.tier_level = 'ZSM'
ORDER BY r.zsm_id;
