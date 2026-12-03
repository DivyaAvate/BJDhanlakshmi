-- ============================================================================
-- release/allocation_zsm472.sql   (FALLBACK — preferred method is the importer:
--   node scripts/import-zsm-allocation.cjs docs/allocation_zsm472.csv \
--        --apply --db <prod_db> --confirm-production )
--
-- Loads the APPROVED ZSM 472 prize allocation from docs/allocation_zsm472.csv
-- into zsm_prize_inventory. 25 prizes, 4,631 units in total.
--
--   * Sets allocated_quantity ONLY. drawn_quantity is never written
--     (new rows get the column default 0; existing rows keep their value).
--   * ZSM 589 is NOT included: its allocation is pending business approval.
--   * Same validations as the importer; any failure aborts BEFORE writing:
--       - zsm 472 exists and is a ZSM, every prize_id exists
--       - new allocated_quantity >= quantity already drawn
--       - per prize, SUM(allocated over all ZSMs) <= prizes.total_quantity
--   * Idempotent: a second run changes nothing.
--   * Requires release/deploy_migrations.sql to have been applied first.
--
-- Run:  mysql -h <host> -u <user> -p <database> < allocation_zsm472.sql
-- ============================================================================

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- session-only staging table (TEMPORARY: not production data, gone at disconnect)
DROP TEMPORARY TABLE IF EXISTS `dl_alloc`;
CREATE TEMPORARY TABLE `dl_alloc` (
  `zsm_id` INT NOT NULL,
  `prize_id` INT NOT NULL,
  `allocated_quantity` INT NOT NULL,
  PRIMARY KEY (`zsm_id`, `prize_id`)
) ENGINE=InnoDB;

INSERT INTO `dl_alloc` (`zsm_id`, `prize_id`, `allocated_quantity`) VALUES
  (472, 42,    1),   -- Thar
  (472, 44,    6),   -- Alto
  (472, 46,  104),   -- Cooler
  (472, 47,   18),   -- Electric Bike
  (472, 48,    5),   -- Fridge
  (472, 49, 2156),   -- Wall Clock
  (472, 50, 1019),   -- Iron
  (472, 51,  163),   -- Dinner Set
  (472, 52,  163),   -- Silver Coin
  (472, 53,  104),   -- Gas Shegadi
  (472, 54,  104),   -- Induction
  (472, 56,  104),   -- Mixer
  (472, 57,  104),   -- Home Theatre
  (472, 58,  104),   -- Table Fan
  (472, 59,    5),   -- RO (water Purifier)
  (472, 60,    5),   -- Shilai Machine
  (472, 61,   10),   -- Infrared Chulha
  (472, 62,   15),   -- Sheti Fawarni Pump
  (472, 63,   56),   -- OTG Oven
  (472, 64,  349),   -- Cycle
  (472, 65,    5),   -- Mobile
  (472, 66,    5),   -- Washing Machine
  (472, 67,    5),   -- 43 Inch TV
  (472, 68,    5),   -- 1 Gram Gold
  (472, 70,   16);  -- Honda Activa

-- ---------------------------------------------------------------- validation
-- 1. ZSM exists and has role ZSM
SET @dl_bad := (SELECT COUNT(*) FROM (SELECT DISTINCT zsm_id FROM `dl_alloc`) a
  LEFT JOIN `hierarchy_users` h ON h.id = a.zsm_id AND h.role = 'ZSM' WHERE h.id IS NULL);
SET @dl_sql := IF(@dl_bad = 0, 'SELECT ''check 1 OK: ZSM exists'' AS alloc_status',
  'SELECT * FROM `ABORT_alloc_unknown_zsm_id`');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

-- 2. every prize exists
SET @dl_bad := (SELECT COUNT(*) FROM `dl_alloc` a LEFT JOIN `prizes` p ON p.id = a.prize_id WHERE p.id IS NULL);
SET @dl_sql := IF(@dl_bad = 0, 'SELECT ''check 2 OK: all prizes exist'' AS alloc_status',
  'SELECT * FROM `ABORT_alloc_unknown_prize_id`');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

-- 3. never allocate below what has already been drawn
SET @dl_bad := (SELECT COUNT(*) FROM `dl_alloc` a
  JOIN `zsm_prize_inventory` i ON i.zsm_id = a.zsm_id AND i.prize_id = a.prize_id
  WHERE a.allocated_quantity < i.drawn_quantity);
SET @dl_sql := IF(@dl_bad = 0, 'SELECT ''check 3 OK: allocated >= drawn'' AS alloc_status',
  'SELECT * FROM `ABORT_alloc_below_drawn_quantity`');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

-- 4. per prize: allocations of ALL ZSMs after this import <= prizes.total_quantity
--    (built in a second temp table: MySQL cannot open one TEMPORARY table twice in a query)
DROP TEMPORARY TABLE IF EXISTS `dl_alloc_after`;
CREATE TEMPORARY TABLE `dl_alloc_after` (`prize_id` INT NOT NULL, `qty` INT NOT NULL) ENGINE=InnoDB;
-- existing inventory rows, with the new quantity where this file changes them
INSERT INTO `dl_alloc_after` (`prize_id`, `qty`)
SELECT i.prize_id, COALESCE(a.allocated_quantity, i.allocated_quantity)
FROM `zsm_prize_inventory` i
LEFT JOIN `dl_alloc` a ON a.zsm_id = i.zsm_id AND a.prize_id = i.prize_id;
-- rows this file adds
INSERT INTO `dl_alloc_after` (`prize_id`, `qty`)
SELECT a.prize_id, a.allocated_quantity
FROM `dl_alloc` a
LEFT JOIN `zsm_prize_inventory` i ON i.zsm_id = a.zsm_id AND i.prize_id = a.prize_id
WHERE i.id IS NULL;
SET @dl_bad := (SELECT COUNT(*) FROM (
    SELECT t.prize_id, SUM(t.qty) AS after_total FROM `dl_alloc_after` t GROUP BY t.prize_id
  ) s JOIN `prizes` p ON p.id = s.prize_id WHERE s.after_total > p.total_quantity);
SET @dl_sql := IF(@dl_bad = 0, 'SELECT ''check 4 OK: within prizes.total_quantity'' AS alloc_status',
  'SELECT * FROM `ABORT_alloc_exceeds_prizes_total_quantity`');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;
DROP TEMPORARY TABLE IF EXISTS `dl_alloc_after`;

-- ---------------------------------------------------------------- apply
-- existing rows: allocated_quantity only (drawn_quantity untouched)
UPDATE `zsm_prize_inventory` i
JOIN `dl_alloc` a ON a.zsm_id = i.zsm_id AND a.prize_id = i.prize_id
SET i.allocated_quantity = a.allocated_quantity
WHERE i.allocated_quantity <> a.allocated_quantity;

-- missing rows: insert (drawn_quantity takes its default 0)
INSERT INTO `zsm_prize_inventory` (`zsm_id`, `prize_id`, `allocated_quantity`)
SELECT a.zsm_id, a.prize_id, a.allocated_quantity
FROM `dl_alloc` a
WHERE NOT EXISTS (SELECT 1 FROM `zsm_prize_inventory` i WHERE i.zsm_id = a.zsm_id AND i.prize_id = a.prize_id)
ORDER BY a.prize_id;

DROP TEMPORARY TABLE IF EXISTS `dl_alloc`;  -- session-only staging table

-- ---------------------------------------------------------------- verify
SELECT zsm_id, COUNT(*) AS prizes, SUM(allocated_quantity) AS allocated, SUM(drawn_quantity) AS drawn
FROM `zsm_prize_inventory` GROUP BY zsm_id;
-- expected for 472: prizes = 25, allocated = 4631
