-- ============================================================================
-- release/allocation_zsm589.sql
--
-- ZSM 589 (Diamond1) prize allocation, CONFIRMED by the business 2026-12-04:
-- same BSM tier gifts as ZSM 472 + Honda Activa x1 per Gold (ASM) member
-- + Alto x1 per Platinum (RSM) member + the 117-gift Diamond list.
-- Source: docs/allocation_zsm589.csv (25 prizes, 3,008 units).
--
-- Two parts, both RAISE-ONLY:
--   A. prizes.total_quantity for 12 prizes is raised to the combined need of
--      ZSM 472 + ZSM 589 (physical stock confirmed by the business).
--      A value already at or above the target is left alone; never lowered.
--   B. zsm_prize_inventory.allocated_quantity for ZSM 589 is raised to the CSV
--      quantity (missing rows are inserted). Never lowered.
--
--   * drawn_quantity (prizes and zsm_prize_inventory) is never written.
--   * Every check runs BEFORE any write; a failed check aborts the script with
--     an "ABORT_..." table-not-found error and nothing is changed.
--   * Safe to run twice: the second run changes nothing.
--   * Requires release/deploy_migrations.sql and allocation_zsm472.sql first.
--
-- Run:  mysql -h <host> -u <user> -p <database> < allocation_zsm589.sql
-- ============================================================================

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- session-only staging tables (TEMPORARY: not production data, gone at disconnect)
DROP TEMPORARY TABLE IF EXISTS `dl_stock`;
CREATE TEMPORARY TABLE `dl_stock` (
  `prize_id` INT NOT NULL PRIMARY KEY,
  `target_total` INT NOT NULL
) ENGINE=InnoDB;

-- target = ZSM 472 need + ZSM 589 need (value before this file, on the live copy, in the comment)
INSERT INTO `dl_stock` (`prize_id`, `target_total`) VALUES
  (44,   11),   -- Alto: 6 -> 11
  (46,  181),   -- Cooler: 134 -> 181
  (50, 1691),   -- Iron: 1608 -> 1691
  (51,  271),   -- Dinner Set: 268 -> 271
  (52,  271),   -- Silver Coin: 268 -> 271
  (53,  181),   -- Gas Shegadi: 134 -> 181
  (54,  181),   -- Induction: 134 -> 181
  (56,  181),   -- Mixer: 134 -> 181
  (57,  181),   -- Home Theatre: 134 -> 181
  (58,  181),   -- Table Fan: 134 -> 181
  (64,  582),   -- Cycle: 402 -> 582
  (70,   31);   -- Honda Activa: 16 -> 31

DROP TEMPORARY TABLE IF EXISTS `dl_alloc`;
CREATE TEMPORARY TABLE `dl_alloc` (
  `zsm_id` INT NOT NULL,
  `prize_id` INT NOT NULL,
  `allocated_quantity` INT NOT NULL,
  PRIMARY KEY (`zsm_id`, `prize_id`)
) ENGINE=InnoDB;

INSERT INTO `dl_alloc` (`zsm_id`, `prize_id`, `allocated_quantity`) VALUES
  (589, 42,    1),   -- Thar
  (589, 44,    5),   -- Alto
  (589, 46,   77),   -- Cooler
  (589, 47,    7),   -- Electric Bike
  (589, 48,    5),   -- Fridge
  (589, 49, 1281),   -- Wall Clock
  (589, 50,  672),   -- Iron
  (589, 51,  108),   -- Dinner Set
  (589, 52,  108),   -- Silver Coin
  (589, 53,   77),   -- Gas Shegadi
  (589, 54,   77),   -- Induction
  (589, 56,   77),   -- Mixer
  (589, 57,   77),   -- Home Theatre
  (589, 58,   77),   -- Table Fan
  (589, 59,    5),   -- RO (water Purifier)
  (589, 60,    5),   -- Shilai Machine
  (589, 61,   10),   -- Infrared Chulha
  (589, 62,   15),   -- Sheti Fawarni Pump
  (589, 63,   56),   -- OTG Oven
  (589, 64,  233),   -- Cycle
  (589, 65,    5),   -- Mobile
  (589, 66,    5),   -- Washing Machine
  (589, 67,    5),   -- 43 Inch TV
  (589, 68,    5),   -- 1 Gram Gold
  (589, 70,   15);   -- Honda Activa

-- ---------------------------------------------------------------- validation (no writes yet)
-- 1. ZSM 589 exists and has role ZSM
SET @dl_bad := (SELECT COUNT(*) FROM (SELECT DISTINCT zsm_id FROM `dl_alloc`) a
  LEFT JOIN `hierarchy_users` h ON h.id = a.zsm_id AND h.role = 'ZSM' WHERE h.id IS NULL);
SET @dl_sql := IF(@dl_bad = 0, 'SELECT ''check 1 OK: ZSM exists'' AS alloc_status',
  'SELECT * FROM `ABORT_alloc_unknown_zsm_id`');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

-- 2. every prize exists (allocation and stock lists)
SET @dl_bad := (SELECT COUNT(*) FROM `dl_alloc` a LEFT JOIN `prizes` p ON p.id = a.prize_id WHERE p.id IS NULL)
             + (SELECT COUNT(*) FROM `dl_stock` s LEFT JOIN `prizes` p ON p.id = s.prize_id WHERE p.id IS NULL);
SET @dl_sql := IF(@dl_bad = 0, 'SELECT ''check 2 OK: all prizes exist'' AS alloc_status',
  'SELECT * FROM `ABORT_alloc_unknown_prize_id`');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

-- 3. new allocation >= quantity already drawn
SET @dl_bad := (SELECT COUNT(*) FROM `dl_alloc` a
  JOIN `zsm_prize_inventory` i ON i.zsm_id = a.zsm_id AND i.prize_id = a.prize_id
  WHERE GREATEST(i.allocated_quantity, a.allocated_quantity) < i.drawn_quantity);
SET @dl_sql := IF(@dl_bad = 0, 'SELECT ''check 3 OK: allocated >= drawn'' AS alloc_status',
  'SELECT * FROM `ABORT_alloc_below_drawn_quantity`');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

-- 4. per prize: allocations of ALL ZSMs after this file <= total_quantity after this file
--    (second temp table: MySQL cannot open one TEMPORARY table twice in a query)
DROP TEMPORARY TABLE IF EXISTS `dl_alloc_after`;
CREATE TEMPORARY TABLE `dl_alloc_after` (`prize_id` INT NOT NULL, `qty` INT NOT NULL) ENGINE=InnoDB;
INSERT INTO `dl_alloc_after` (`prize_id`, `qty`)
SELECT i.prize_id, GREATEST(i.allocated_quantity, COALESCE(a.allocated_quantity, 0))
FROM `zsm_prize_inventory` i
LEFT JOIN `dl_alloc` a ON a.zsm_id = i.zsm_id AND a.prize_id = i.prize_id;
INSERT INTO `dl_alloc_after` (`prize_id`, `qty`)
SELECT a.prize_id, a.allocated_quantity
FROM `dl_alloc` a
LEFT JOIN `zsm_prize_inventory` i ON i.zsm_id = a.zsm_id AND i.prize_id = a.prize_id
WHERE i.id IS NULL;
SET @dl_bad := (SELECT COUNT(*) FROM (
    SELECT t.prize_id, SUM(t.qty) AS after_total FROM `dl_alloc_after` t GROUP BY t.prize_id
  ) s JOIN `prizes` p ON p.id = s.prize_id
  LEFT JOIN `dl_stock` k ON k.prize_id = s.prize_id
  WHERE s.after_total > GREATEST(p.total_quantity, COALESCE(k.target_total, 0)));
SET @dl_sql := IF(@dl_bad = 0, 'SELECT ''check 4 OK: within prizes.total_quantity'' AS alloc_status',
  'SELECT * FROM `ABORT_alloc_exceeds_prizes_total_quantity`');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;
DROP TEMPORARY TABLE IF EXISTS `dl_alloc_after`;

-- ---------------------------------------------------------------- apply (raise only)
-- A. prizes.total_quantity (drawn_quantity untouched)
UPDATE `prizes` p
JOIN `dl_stock` s ON s.prize_id = p.id
SET p.total_quantity = s.target_total
WHERE p.total_quantity < s.target_total;

-- B1. existing ZSM 589 rows: allocated_quantity only, only upwards
UPDATE `zsm_prize_inventory` i
JOIN `dl_alloc` a ON a.zsm_id = i.zsm_id AND a.prize_id = i.prize_id
SET i.allocated_quantity = a.allocated_quantity
WHERE i.allocated_quantity < a.allocated_quantity;

-- B2. missing ZSM 589 rows: insert (drawn_quantity takes its default 0)
INSERT INTO `zsm_prize_inventory` (`zsm_id`, `prize_id`, `allocated_quantity`)
SELECT a.zsm_id, a.prize_id, a.allocated_quantity
FROM `dl_alloc` a
WHERE NOT EXISTS (SELECT 1 FROM `zsm_prize_inventory` i WHERE i.zsm_id = a.zsm_id AND i.prize_id = a.prize_id)
ORDER BY a.prize_id;

-- ---------------------------------------------------------------- verify
SELECT p.id, p.name, p.total_quantity, s.target_total
FROM `prizes` p JOIN `dl_stock` s ON s.prize_id = p.id ORDER BY p.id;
-- expected: total_quantity >= target_total on all 12 rows

SELECT zsm_id, COUNT(*) AS prizes, SUM(allocated_quantity) AS allocated, SUM(drawn_quantity) AS drawn
FROM `zsm_prize_inventory` GROUP BY zsm_id;
-- expected for 589: prizes = 25, allocated = 3008; 472 unchanged (prizes = 25, allocated = 4631)

DROP TEMPORARY TABLE IF EXISTS `dl_stock`;
DROP TEMPORARY TABLE IF EXISTS `dl_alloc`;
