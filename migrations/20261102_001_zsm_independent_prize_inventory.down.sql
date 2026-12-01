-- ============================================================================
-- Migration: 20261102_001_zsm_independent_prize_inventory.down.sql
-- Rollback for zsm_prize_inventory
-- ============================================================================

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `zsm_prize_inventory`;

UPDATE `prizes` SET `total_quantity` = 1 WHERE `id` = 42;
UPDATE `prizes` SET `total_quantity` = 5 WHERE `id` = 65;
UPDATE `prizes` SET `total_quantity` = 5 WHERE `id` = 59;
UPDATE `prizes` SET `total_quantity` = 5 WHERE `id` = 66;
UPDATE `prizes` SET `total_quantity` = 5 WHERE `id` = 60;
UPDATE `prizes` SET `total_quantity` = 5 WHERE `id` = 48;
UPDATE `prizes` SET `total_quantity` = 10 WHERE `id` = 61;
UPDATE `prizes` SET `total_quantity` = 5 WHERE `id` = 67;
UPDATE `prizes` SET `total_quantity` = 15 WHERE `id` = 62;
UPDATE `prizes` SET `total_quantity` = 5 WHERE `id` = 68;
UPDATE `prizes` SET `total_quantity` = 56 WHERE `id` = 63;

SET FOREIGN_KEY_CHECKS = 1;

