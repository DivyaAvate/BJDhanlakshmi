-- ============================================================================
-- release/allocation_zsm589.sql
--
-- ZSM 589 (Diamond1) prize allocation, confirmed by the business 2026-12-04:
-- same BSM tier gifts as ZSM 472 + Honda Activa x1 per Gold (ASM) member
-- + Alto x1 per Platinum (RSM) member + the 117-gift Diamond list.
-- Source: docs/allocation_zsm589.csv (25 prizes, 3,008 units).
--
-- Stock rule (final): each Diamond has its OWN independent stock in
-- zsm_prize_inventory. prizes.total_quantity is only the SUM of all Diamonds'
-- allocations and never blocks one Diamond because of another.
--
--   A. zsm_prize_inventory.allocated_quantity for ZSM 589 is raised to the CSV
--      quantity (missing rows are inserted). Never lowered.
--   B. prizes.total_quantity is raised to SUM(allocated_quantity) over all
--      Diamonds, for every prize. Never lowered.
--
--   * drawn_quantity (prizes and zsm_prize_inventory) is never written.
--   * Checks (per Diamond only) run BEFORE any write; a failed check aborts the
--     script with an "ABORT_..." table-not-found error and nothing is changed.
--   * Safe to run twice: the second run changes nothing.
--   * Requires release/deploy_migrations.sql first. Run allocation_zsm472.sql
--     before this file if ZSM 472 is not loaded yet.
--
-- Run:  mysql -h <host> -u <user> -p <database> < allocation_zsm589.sql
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

-- 2. every prize exists
SET @dl_bad := (SELECT COUNT(*) FROM `dl_alloc` a LEFT JOIN `prizes` p ON p.id = a.prize_id WHERE p.id IS NULL);
SET @dl_sql := IF(@dl_bad = 0, 'SELECT ''check 2 OK: all prizes exist'' AS alloc_status',
  'SELECT * FROM `ABORT_alloc_unknown_prize_id`');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

-- 3. per Diamond: new allocation >= what THIS Diamond already drew (other Diamonds play no part)
SET @dl_bad := (SELECT COUNT(*) FROM `dl_alloc` a
  JOIN `zsm_prize_inventory` i ON i.zsm_id = a.zsm_id AND i.prize_id = a.prize_id
  WHERE GREATEST(i.allocated_quantity, a.allocated_quantity) < i.drawn_quantity);
SET @dl_sql := IF(@dl_bad = 0, 'SELECT ''check 3 OK: allocated >= drawn (per Diamond)'' AS alloc_status',
  'SELECT * FROM `ABORT_alloc_below_drawn_quantity`');
PREPARE dl_stmt FROM @dl_sql; EXECUTE dl_stmt; DEALLOCATE PREPARE dl_stmt;

-- ---------------------------------------------------------------- apply (raise only)
-- A1. existing ZSM 589 rows: allocated_quantity only, only upwards (drawn_quantity untouched)
UPDATE `zsm_prize_inventory` i
JOIN `dl_alloc` a ON a.zsm_id = i.zsm_id AND a.prize_id = i.prize_id
SET i.allocated_quantity = a.allocated_quantity
WHERE i.allocated_quantity < a.allocated_quantity;

-- A2. missing ZSM 589 rows: insert (drawn_quantity takes its default 0)
INSERT INTO `zsm_prize_inventory` (`zsm_id`, `prize_id`, `allocated_quantity`)
SELECT a.zsm_id, a.prize_id, a.allocated_quantity
FROM `dl_alloc` a
WHERE NOT EXISTS (SELECT 1 FROM `zsm_prize_inventory` i WHERE i.zsm_id = a.zsm_id AND i.prize_id = a.prize_id)
ORDER BY a.prize_id;

-- B. prizes.total_quantity := SUM of all Diamonds' allocations, every prize, raise only
--    (derived table is materialized first, so updating prizes while reading inventory is fine)
UPDATE `prizes` p
JOIN (SELECT prize_id, SUM(allocated_quantity) AS alloc_sum
        FROM `zsm_prize_inventory` GROUP BY prize_id) s ON s.prize_id = p.id
SET p.total_quantity = s.alloc_sum
WHERE p.total_quantity < s.alloc_sum;

DROP TEMPORARY TABLE IF EXISTS `dl_alloc`;  -- session-only staging table

-- ---------------------------------------------------------------- verify
SELECT p.id, p.name, p.total_quantity, s.alloc_sum, p.drawn_quantity
FROM `prizes` p
JOIN (SELECT prize_id, SUM(allocated_quantity) AS alloc_sum FROM `zsm_prize_inventory` GROUP BY prize_id) s ON s.prize_id = p.id
ORDER BY p.id;
-- expected: total_quantity >= alloc_sum on every row

SELECT zsm_id, COUNT(*) AS prizes, SUM(allocated_quantity) AS allocated, SUM(drawn_quantity) AS drawn
FROM `zsm_prize_inventory` GROUP BY zsm_id;
-- expected for 589: prizes = 25, allocated = 3008; 472 unchanged (prizes = 25, allocated = 4631)
