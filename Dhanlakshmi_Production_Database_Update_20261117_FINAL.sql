-- ============================================================================
-- PRODUCTION DATABASE UPDATE SCRIPT (FINAL RELEASE)
-- Project: B.J. Dhanlakshmi Mahaevents
-- Script Name: Dhanlakshmi_Production_Database_Update_20261117_FINAL.sql
-- Target Database: Hostinger / Production VPS MySQL (/www/wwwroot/bjdhanlakshmi)
-- Release Date: 2026-11-17
--
-- DESCRIPTION:
-- Standalone, non-destructive, idempotent update script to apply:
--   1. Retailer Agreement acceptance audit columns on `retailers` table:
--      - `agreement_accepted_at` TIMESTAMP NULL DEFAULT NULL
--      - `agreement_version` VARCHAR(50) NULL DEFAULT NULL
--   2. ZSM2 (#589 - Praveen Mishra, Diamond 1) BSM threshold rules:
--      - 250 to 499 coupons: 25 gifts
--      - 500 to 999 coupons: 51 gifts
--      - 1,000 to 1,999 coupons: 71 gifts
--      - 2,000+ coupons: 141 gifts (Final Diamond 1 threshold, max_coupons = NULL)
--   3. Preserves ZSM1 (#472 - Sandip Karale) final 3,000+ coupon rule (201 gifts)
--   4. Creates `zsm_prize_inventory` table for independent ZSM Diamond Draw accounting
--   5. Allocates 117 prizes independently to ZSM1 (#472) and 117 to ZSM2 (#589)
--   6. Updates master `prizes` table total quantities to support 234 available prizes
--   7. Strictly preserves historical Thar winner #5 (drawn_quantity remains 1)
--
-- FRONTEND & LOGO UPDATES NOTE:
--   - The approved retailer agreement display, responsive container layout,
--     official agreement PDF download, live broadcast setup gate, and
--     full-screen admin control room operate seamlessly with these columns.
--   - Zero destructive operations, zero table drops, zero data deletion.
--
-- SAFETY INVARIANTS:
--   - 100% Idempotent (safe to run multiple times).
--   - Preserves existing foreign keys, primary keys, and auto-increments.
--   - Zero deletion of customers, retailers, coupons, payments, or winners.
--   - Does NOT reset drawn_quantity on prizes or zsm_prize_inventory.
--   - Transactional execution with validation queries included.
-- ============================================================================

SET FOREIGN_KEY_CHECKS = 0;
START TRANSACTION;

-- ============================================================================
-- SECTION 1: ADD RETAILER AGREEMENT AUDIT COLUMNS TO RETAILERS TABLE
-- ============================================================================

SET @existAcceptedAt := (
  SELECT COUNT(*) 
  FROM information_schema.COLUMNS 
  WHERE table_schema = DATABASE() 
    AND table_name = 'retailers' 
    AND column_name = 'agreement_accepted_at'
);

SET @sqlAcceptedAt := IF(
  @existAcceptedAt = 0, 
  'ALTER TABLE `retailers` ADD COLUMN `agreement_accepted_at` TIMESTAMP NULL DEFAULT NULL AFTER `payment_status`', 
  'SELECT 1'
);

PREPARE stmtAcceptedAt FROM @sqlAcceptedAt;
EXECUTE stmtAcceptedAt;
DEALLOCATE PREPARE stmtAcceptedAt;

SET @existAgrVersion := (
  SELECT COUNT(*) 
  FROM information_schema.COLUMNS 
  WHERE table_schema = DATABASE() 
    AND table_name = 'retailers' 
    AND column_name = 'agreement_version'
);

SET @sqlAgrVersion := IF(
  @existAgrVersion = 0, 
  'ALTER TABLE `retailers` ADD COLUMN `agreement_version` VARCHAR(50) NULL DEFAULT NULL AFTER `agreement_accepted_at`', 
  'SELECT 1'
);

PREPARE stmtAgrVersion FROM @sqlAgrVersion;
EXECUTE stmtAgrVersion;
DEALLOCATE PREPARE stmtAgrVersion;


-- ============================================================================
-- SECTION 2: CONFIGURE ZSM1 & ZSM2 COUPON THRESHOLD RULES
-- ============================================================================

-- 2.1 ZSM1 (#472 - Sandip Karale) BSM Threshold Rules
INSERT INTO `zsm_draw_rules` (`zsm_id`, `tier_level`, `min_coupons`, `max_coupons`, `condition_name`, `total_gifts`, `gift_breakdown`)
VALUES
  (472, 'BSM', 250, 499, '250 Coupons Condition', 25, '[{"name":"Wall Clock","tier":3,"prize_id":49,"quantity":9},{"name":"Iron","tier":3,"prize_id":50,"quantity":6},{"name":"Gas Shegadi","tier":3,"prize_id":53,"quantity":1},{"name":"Table Fan","tier":3,"prize_id":58,"quantity":1},{"name":"Induction","tier":3,"prize_id":54,"quantity":1},{"name":"Dinner Set","tier":3,"prize_id":51,"quantity":1},{"name":"Silver Coin","tier":3,"prize_id":52,"quantity":1},{"name":"Mixer","tier":3,"prize_id":56,"quantity":1},{"name":"Home Theatre","tier":3,"prize_id":57,"quantity":1},{"name":"Cooler","tier":2,"prize_id":46,"quantity":1},{"name":"Cycle","tier":2,"prize_id":64,"quantity":2}]'),
  (472, 'BSM', 500, 999, '500 Coupons Condition', 51, '[{"name":"Wall Clock","tier":3,"prize_id":49,"quantity":23},{"name":"Iron","tier":3,"prize_id":50,"quantity":13},{"name":"Gas Shegadi","tier":3,"prize_id":53,"quantity":1},{"name":"Table Fan","tier":3,"prize_id":58,"quantity":1},{"name":"Induction","tier":3,"prize_id":54,"quantity":1},{"name":"Dinner Set","tier":3,"prize_id":51,"quantity":2},{"name":"Silver Coin","tier":3,"prize_id":52,"quantity":2},{"name":"Mixer","tier":3,"prize_id":56,"quantity":1},{"name":"Home Theatre","tier":3,"prize_id":57,"quantity":1},{"name":"Cooler","tier":2,"prize_id":46,"quantity":1},{"name":"Cycle","tier":2,"prize_id":64,"quantity":5}]'),
  (472, 'BSM', 1000, 1999, '1,000 Coupons Condition', 71, '[{"name":"Wall Clock","tier":3,"prize_id":49,"quantity":45},{"name":"Iron","tier":3,"prize_id":50,"quantity":12},{"name":"Gas Shegadi","tier":3,"prize_id":53,"quantity":1},{"name":"Table Fan","tier":3,"prize_id":58,"quantity":1},{"name":"Induction","tier":3,"prize_id":54,"quantity":1},{"name":"Dinner Set","tier":3,"prize_id":51,"quantity":2},{"name":"Silver Coin","tier":3,"prize_id":52,"quantity":2},{"name":"Mixer","tier":3,"prize_id":56,"quantity":1},{"name":"Home Theatre","tier":3,"prize_id":57,"quantity":1},{"name":"Cooler","tier":2,"prize_id":46,"quantity":1},{"name":"Cycle","tier":2,"prize_id":64,"quantity":3},{"name":"Electric Bike","tier":2,"prize_id":47,"quantity":1}]'),
  (472, 'BSM', 2000, 2999, '2,000 Coupons Condition', 141, '[{"name":"Wall Clock","tier":3,"prize_id":49,"quantity":89},{"name":"Iron","tier":3,"prize_id":50,"quantity":24},{"name":"Gas Shegadi","tier":3,"prize_id":53,"quantity":2},{"name":"Table Fan","tier":3,"prize_id":58,"quantity":2},{"name":"Induction","tier":3,"prize_id":54,"quantity":2},{"name":"Dinner Set","tier":3,"prize_id":51,"quantity":4},{"name":"Silver Coin","tier":3,"prize_id":52,"quantity":4},{"name":"Mixer","tier":3,"prize_id":56,"quantity":2},{"name":"Home Theatre","tier":3,"prize_id":57,"quantity":2},{"name":"Cooler","tier":2,"prize_id":46,"quantity":2},{"name":"Cycle","tier":2,"prize_id":64,"quantity":6},{"name":"Electric Bike","tier":2,"prize_id":47,"quantity":2}]'),
  (472, 'BSM', 3000, NULL, '3,000 Coupons Condition', 201, '[{"name":"Wall Clock","tier":3,"prize_id":49,"quantity":126},{"name":"Iron","tier":3,"prize_id":50,"quantity":35},{"name":"Gas Shegadi","tier":3,"prize_id":53,"quantity":3},{"name":"Table Fan","tier":3,"prize_id":58,"quantity":3},{"name":"Induction","tier":3,"prize_id":54,"quantity":3},{"name":"Dinner Set","tier":3,"prize_id":51,"quantity":6},{"name":"Silver Coin","tier":3,"prize_id":52,"quantity":6},{"name":"Mixer","tier":3,"prize_id":56,"quantity":3},{"name":"Home Theatre","tier":3,"prize_id":57,"quantity":3},{"name":"Cooler","tier":2,"prize_id":46,"quantity":3},{"name":"Cycle","tier":2,"prize_id":64,"quantity":8},{"name":"Electric Bike","tier":2,"prize_id":47,"quantity":2}]')
ON DUPLICATE KEY UPDATE
  `max_coupons` = VALUES(`max_coupons`),
  `condition_name` = VALUES(`condition_name`),
  `total_gifts` = VALUES(`total_gifts`),
  `gift_breakdown` = VALUES(`gift_breakdown`);

-- 2.2 ZSM2 (#589 - Praveen Mishra, Diamond 1) BSM Threshold Rules
INSERT INTO `zsm_draw_rules` (`zsm_id`, `tier_level`, `min_coupons`, `max_coupons`, `condition_name`, `total_gifts`, `gift_breakdown`)
VALUES
  (589, 'BSM', 250, 499, '250 Coupons Condition', 25, '[{"name":"Wall Clock","tier":3,"prize_id":49,"quantity":9},{"name":"Iron","tier":3,"prize_id":50,"quantity":6},{"name":"Gas Shegadi","tier":3,"prize_id":53,"quantity":1},{"name":"Table Fan","tier":3,"prize_id":58,"quantity":1},{"name":"Induction","tier":3,"prize_id":54,"quantity":1},{"name":"Dinner Set","tier":3,"prize_id":51,"quantity":1},{"name":"Silver Coin","tier":3,"prize_id":52,"quantity":1},{"name":"Mixer","tier":3,"prize_id":56,"quantity":1},{"name":"Home Theatre","tier":3,"prize_id":57,"quantity":1},{"name":"Cooler","tier":2,"prize_id":46,"quantity":1},{"name":"Cycle","tier":2,"prize_id":64,"quantity":2}]'),
  (589, 'BSM', 500, 999, '500 Coupons Condition', 51, '[{"name":"Wall Clock","tier":3,"prize_id":49,"quantity":23},{"name":"Iron","tier":3,"prize_id":50,"quantity":13},{"name":"Gas Shegadi","tier":3,"prize_id":53,"quantity":1},{"name":"Table Fan","tier":3,"prize_id":58,"quantity":1},{"name":"Induction","tier":3,"prize_id":54,"quantity":1},{"name":"Dinner Set","tier":3,"prize_id":51,"quantity":2},{"name":"Silver Coin","tier":3,"prize_id":52,"quantity":2},{"name":"Mixer","tier":3,"prize_id":56,"quantity":1},{"name":"Home Theatre","tier":3,"prize_id":57,"quantity":1},{"name":"Cooler","tier":2,"prize_id":46,"quantity":1},{"name":"Cycle","tier":2,"prize_id":64,"quantity":5}]'),
  (589, 'BSM', 1000, 1999, '1,000 Coupons Condition', 71, '[{"name":"Wall Clock","tier":3,"prize_id":49,"quantity":45},{"name":"Iron","tier":3,"prize_id":50,"quantity":12},{"name":"Gas Shegadi","tier":3,"prize_id":53,"quantity":1},{"name":"Table Fan","tier":3,"prize_id":58,"quantity":1},{"name":"Induction","tier":3,"prize_id":54,"quantity":1},{"name":"Dinner Set","tier":3,"prize_id":51,"quantity":2},{"name":"Silver Coin","tier":3,"prize_id":52,"quantity":2},{"name":"Mixer","tier":3,"prize_id":56,"quantity":1},{"name":"Home Theatre","tier":3,"prize_id":57,"quantity":1},{"name":"Cooler","tier":2,"prize_id":46,"quantity":1},{"name":"Cycle","tier":2,"prize_id":64,"quantity":3},{"name":"Electric Bike","tier":2,"prize_id":47,"quantity":1}]'),
  (589, 'BSM', 2000, NULL, '2,000 Coupons Condition (141 Gifts)', 141, '[{"name":"Wall Clock","tier":3,"prize_id":49,"quantity":89},{"name":"Iron","tier":3,"prize_id":50,"quantity":24},{"name":"Gas Shegadi","tier":3,"prize_id":53,"quantity":2},{"name":"Table Fan","tier":3,"prize_id":58,"quantity":2},{"name":"Induction","tier":3,"prize_id":54,"quantity":2},{"name":"Dinner Set","tier":3,"prize_id":51,"quantity":4},{"name":"Silver Coin","tier":3,"prize_id":52,"quantity":4},{"name":"Mixer","tier":3,"prize_id":56,"quantity":2},{"name":"Home Theatre","tier":3,"prize_id":57,"quantity":2},{"name":"Cooler","tier":2,"prize_id":46,"quantity":2},{"name":"Cycle","tier":2,"prize_id":64,"quantity":6},{"name":"Electric Bike","tier":2,"prize_id":47,"quantity":2}]')
ON DUPLICATE KEY UPDATE
  `max_coupons` = VALUES(`max_coupons`),
  `condition_name` = VALUES(`condition_name`),
  `total_gifts` = VALUES(`total_gifts`),
  `gift_breakdown` = VALUES(`gift_breakdown`);

-- 2.3 Ensure ZSM Tier Rule (117 Diamond Grand Prizes) is present for both ZSMs
INSERT INTO `zsm_draw_rules` (`zsm_id`, `tier_level`, `min_coupons`, `max_coupons`, `condition_name`, `total_gifts`, `gift_breakdown`)
VALUES
  (472, 'ZSM', 0, NULL, 'ZSM Diamond Draw (117 Prizes)', 117, '[{"name":"Thar","tier":1,"prize_id":42,"quantity":1},{"name":"Mobile","tier":2,"prize_id":65,"quantity":5},{"name":"RO (water Purifier)","tier":2,"prize_id":59,"quantity":5},{"name":"Washing Machine","tier":2,"prize_id":66,"quantity":5},{"name":"Shilai Machine","tier":2,"prize_id":60,"quantity":5},{"name":"Fridge","tier":2,"prize_id":48,"quantity":5},{"name":"Infrared Chulha","tier":2,"prize_id":61,"quantity":10},{"name":"43 Inch TV","tier":2,"prize_id":67,"quantity":5},{"name":"Sheti Fawarni Pump","tier":2,"prize_id":62,"quantity":15},{"name":"1 Gram Gold","tier":2,"prize_id":68,"quantity":5},{"name":"OTG Oven","tier":2,"prize_id":63,"quantity":56}]'),
  (589, 'ZSM', 0, NULL, 'ZSM Diamond Draw (117 Prizes)', 117, '[{"name":"Thar","tier":1,"prize_id":42,"quantity":1},{"name":"Mobile","tier":2,"prize_id":65,"quantity":5},{"name":"RO (water Purifier)","tier":2,"prize_id":59,"quantity":5},{"name":"Washing Machine","tier":2,"prize_id":66,"quantity":5},{"name":"Shilai Machine","tier":2,"prize_id":60,"quantity":5},{"name":"Fridge","tier":2,"prize_id":48,"quantity":5},{"name":"Infrared Chulha","tier":2,"prize_id":61,"quantity":10},{"name":"43 Inch TV","tier":2,"prize_id":67,"quantity":5},{"name":"Sheti Fawarni Pump","tier":2,"prize_id":62,"quantity":15},{"name":"1 Gram Gold","tier":2,"prize_id":68,"quantity":5},{"name":"OTG Oven","tier":2,"prize_id":63,"quantity":56}]')
ON DUPLICATE KEY UPDATE
  `max_coupons` = VALUES(`max_coupons`),
  `condition_name` = VALUES(`condition_name`),
  `total_gifts` = VALUES(`total_gifts`),
  `gift_breakdown` = VALUES(`gift_breakdown`);


-- ============================================================================
-- SECTION 3: CREATE INDEPENDENT ZSM PRIZE INVENTORY TABLE & ALLOCATIONS
-- ============================================================================

CREATE TABLE IF NOT EXISTS `zsm_prize_inventory` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `zsm_id` INT NOT NULL,
  `prize_id` INT NOT NULL,
  `allocated_quantity` INT NOT NULL DEFAULT 0,
  `drawn_quantity` INT NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_zsm_prize_inv` (`zsm_id`, `prize_id`),
  KEY `idx_zsm_prize_inv_lookup` (`zsm_id`, `prize_id`),
  CONSTRAINT `fk_zsm_prize_inv_zsm` FOREIGN KEY (`zsm_id`) REFERENCES `hierarchy_users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_zsm_prize_inv_prize` FOREIGN KEY (`prize_id`) REFERENCES `prizes` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3.1 ZSM1 (#472 - Sandip Karale) Independent Allocation
INSERT INTO `zsm_prize_inventory` (`zsm_id`, `prize_id`, `allocated_quantity`, `drawn_quantity`)
VALUES
  (472, 42, 1, 0),   -- Thar (1 unit)
  (472, 65, 5, 0),   -- Mobile (5 units)
  (472, 59, 5, 0),   -- RO Water Purifier (5 units)
  (472, 66, 5, 0),   -- Washing Machine (5 units)
  (472, 60, 5, 0),   -- Shilai / Sewing Machine (5 units)
  (472, 48, 5, 0),   -- Fridge (5 units)
  (472, 61, 10, 0),  -- Infrared Chulha (10 units)
  (472, 67, 5, 0),   -- 43 Inch TV (5 units)
  (472, 62, 15, 0),  -- Sheti Fawarni Pump / Spray Pump (15 units)
  (472, 68, 5, 0),   -- 1 Gram Gold (5 units)
  (472, 63, 56, 0)   -- OTG Oven (56 units)
ON DUPLICATE KEY UPDATE
  `allocated_quantity` = VALUES(`allocated_quantity`);

-- 3.2 ZSM2 (#589 - Praveen Mishra, Diamond 1) Independent Allocation
INSERT INTO `zsm_prize_inventory` (`zsm_id`, `prize_id`, `allocated_quantity`, `drawn_quantity`)
VALUES
  (589, 42, 1, 0),   -- Thar (1 unit)
  (589, 65, 5, 0),   -- Mobile (5 units)
  (589, 59, 5, 0),   -- RO Water Purifier (5 units)
  (589, 66, 5, 0),   -- Washing Machine (5 units)
  (589, 60, 5, 0),   -- Shilai / Sewing Machine (5 units)
  (589, 48, 5, 0),   -- Fridge (5 units)
  (589, 61, 10, 0),  -- Infrared Chulha (10 units)
  (589, 67, 5, 0),   -- 43 Inch TV (5 units)
  (589, 62, 15, 0),  -- Sheti Fawarni Pump / Spray Pump (15 units)
  (589, 68, 5, 0),   -- 1 Gram Gold (5 units)
  (589, 63, 56, 0)   -- OTG Oven (56 units)
ON DUPLICATE KEY UPDATE
  `allocated_quantity` = VALUES(`allocated_quantity`);


-- ============================================================================
-- SECTION 4: UPDATE MASTER PRIZES CAPACITY (234 AVAILABLE + 1 HISTORICAL THAR)
-- ============================================================================

UPDATE `prizes` SET `total_quantity` = 3   WHERE `id` = 42; -- Thar (2 available + 1 historical)
UPDATE `prizes` SET `total_quantity` = 10  WHERE `id` = 65; -- Mobile (5 per ZSM)
UPDATE `prizes` SET `total_quantity` = 10  WHERE `id` = 59; -- RO Water Purifier (5 per ZSM)
UPDATE `prizes` SET `total_quantity` = 10  WHERE `id` = 66; -- Washing Machine (5 per ZSM)
UPDATE `prizes` SET `total_quantity` = 10  WHERE `id` = 60; -- Shilai Machine (5 per ZSM)
UPDATE `prizes` SET `total_quantity` = 10  WHERE `id` = 48; -- Fridge (5 per ZSM)
UPDATE `prizes` SET `total_quantity` = 20  WHERE `id` = 61; -- Infrared Chulha (10 per ZSM)
UPDATE `prizes` SET `total_quantity` = 10  WHERE `id` = 67; -- 43 Inch TV (5 per ZSM)
UPDATE `prizes` SET `total_quantity` = 30  WHERE `id` = 62; -- Sheti Fawarni Pump (15 per ZSM)
UPDATE `prizes` SET `total_quantity` = 10  WHERE `id` = 68; -- 1 Gram Gold (5 per ZSM)
UPDATE `prizes` SET `total_quantity` = 112 WHERE `id` = 63; -- OTG Oven (56 per ZSM)

COMMIT;
SET FOREIGN_KEY_CHECKS = 1;


-- ============================================================================
-- SECTION 5: POST-UPDATE VALIDATION QUERIES
-- ============================================================================

-- Query 1: Verify agreement audit columns on retailers table
SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE, COLUMN_DEFAULT
FROM information_schema.COLUMNS
WHERE table_schema = DATABASE()
  AND table_name = 'retailers'
  AND column_name IN ('agreement_accepted_at', 'agreement_version');

-- Query 2: Verify ZSM rule count (Expect: ZSM1=5 BSM rules, ZSM2=4 BSM rules)
SELECT zsm_id, tier_level, COUNT(*) AS rule_count, MIN(min_coupons) AS initial_min, MAX(min_coupons) AS final_threshold
FROM zsm_draw_rules
WHERE tier_level = 'BSM'
GROUP BY zsm_id, tier_level;

-- Query 3: Verify ZSM Prize Inventory Allocations (Expect: 117 for ZSM1, 117 for ZSM2)
SELECT zsm_id, COUNT(*) AS prize_types_count, SUM(allocated_quantity) AS total_allocated, SUM(drawn_quantity) AS total_drawn
FROM zsm_prize_inventory
GROUP BY zsm_id;

-- Query 4: Verify Master Prizes Available Quantities (Expect: Thar=2 available, Total available=234)
SELECT id, name, total_quantity, drawn_quantity, (total_quantity - drawn_quantity) AS available_quantity
FROM prizes
WHERE id IN (42,65,59,66,60,48,61,67,62,68,63)
ORDER BY id;

-- Query 5: Verify Historical Winner #5 Integrity (Thar)
SELECT id, prize_id, customer_id, loan_number, won_at
FROM winners
WHERE id = 5;

-- End of Update Script
