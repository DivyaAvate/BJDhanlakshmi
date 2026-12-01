-- ============================================================================
-- Migration: 20261102_001_zsm_independent_prize_inventory.up.sql
-- Project: Dhanlakshmi Mahaevents
-- Description:
--   1. Creates `zsm_prize_inventory` table to maintain independent prize allocations
--      per ZSM (ZSM1: 117 prizes, ZSM2: 117 prizes, Total: 234 prizes).
--   2. Seeds 117 allocated prizes for ZSM1 (Sandip Karale, #472).
--   3. Seeds 117 allocated prizes for ZSM2 (Praveen Mishra, #589).
--   4. Updates `prizes` master table `total_quantity` to support 234 total units
--      (plus 1 historical Thar drawn, total Thar = 3, remaining = 2).
-- Safety: 100% Non-destructive, idempotent, safe to re-run.
-- ============================================================================

SET FOREIGN_KEY_CHECKS = 0;

-- 1. Create ZSM Prize Inventory Table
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

-- 2. Seed Independent 117-Prize Allocation for ZSM1 (ID: 472)
INSERT INTO `zsm_prize_inventory` (`zsm_id`, `prize_id`, `allocated_quantity`, `drawn_quantity`)
VALUES
  (472, 42, 1, 0),   -- Thar
  (472, 65, 5, 0),   -- Mobile
  (472, 59, 5, 0),   -- RO (water Purifier)
  (472, 66, 5, 0),   -- Washing Machine
  (472, 60, 5, 0),   -- Shilai Machine (Sewing Machine)
  (472, 48, 5, 0),   -- Fridge
  (472, 61, 10, 0),  -- Infrared Chulha
  (472, 67, 5, 0),   -- 43 Inch TV
  (472, 62, 15, 0),  -- Sheti Fawarni Pump (Spray Pump)
  (472, 68, 5, 0),   -- 1 Gram Gold
  (472, 63, 56, 0)   -- OTG Oven
ON DUPLICATE KEY UPDATE
  `allocated_quantity` = VALUES(`allocated_quantity`);

-- 3. Seed Independent 117-Prize Allocation for ZSM2 (ID: 589)
INSERT INTO `zsm_prize_inventory` (`zsm_id`, `prize_id`, `allocated_quantity`, `drawn_quantity`)
VALUES
  (589, 42, 1, 0),   -- Thar
  (589, 65, 5, 0),   -- Mobile
  (589, 59, 5, 0),   -- RO (water Purifier)
  (589, 66, 5, 0),   -- Washing Machine
  (589, 60, 5, 0),   -- Shilai Machine (Sewing Machine)
  (589, 48, 5, 0),   -- Fridge
  (589, 61, 10, 0),  -- Infrared Chulha
  (589, 67, 5, 0),   -- 43 Inch TV
  (589, 62, 15, 0),  -- Sheti Fawarni Pump (Spray Pump)
  (589, 68, 5, 0),   -- 1 Gram Gold
  (589, 63, 56, 0)   -- OTG Oven
ON DUPLICATE KEY UPDATE
  `allocated_quantity` = VALUES(`allocated_quantity`);

-- 4. Update master `prizes` table total_quantity for the 11 Diamond prizes
-- Thar has 1 historical drawn winner (id: 5), so total_quantity = 3 (1 historical + 2 for the 2 ZSM draws)
UPDATE `prizes` SET `total_quantity` = 3 WHERE `id` = 42;
UPDATE `prizes` SET `total_quantity` = 10 WHERE `id` = 65;
UPDATE `prizes` SET `total_quantity` = 10 WHERE `id` = 59;
UPDATE `prizes` SET `total_quantity` = 10 WHERE `id` = 66;
UPDATE `prizes` SET `total_quantity` = 10 WHERE `id` = 60;
UPDATE `prizes` SET `total_quantity` = 10 WHERE `id` = 48;
UPDATE `prizes` SET `total_quantity` = 20 WHERE `id` = 61;
UPDATE `prizes` SET `total_quantity` = 10 WHERE `id` = 67;
UPDATE `prizes` SET `total_quantity` = 30 WHERE `id` = 62;
UPDATE `prizes` SET `total_quantity` = 10 WHERE `id` = 68;
UPDATE `prizes` SET `total_quantity` = 112 WHERE `id` = 63;

SET FOREIGN_KEY_CHECKS = 1;

