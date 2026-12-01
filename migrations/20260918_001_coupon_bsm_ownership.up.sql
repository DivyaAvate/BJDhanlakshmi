-- Migration: 20260918_001_coupon_bsm_ownership.up.sql
-- Description: Add nullable bsm_id column, index, and foreign key to coupons table, and backfill valid historical BSM associations.
-- Environment: MariaDB 11.8.x / MySQL 8.0 Compatible Additive Migration

-- 1. Add nullable bsm_id column after location_id
ALTER TABLE `coupons`
ADD COLUMN `bsm_id` INT NULL DEFAULT NULL AFTER `location_id`;

-- 2. Add index for query performance and hierarchy reporting
ALTER TABLE `coupons`
ADD INDEX `idx_coupons_bsm` (`bsm_id`);

-- 3. Backfill existing coupons where retailer and BSM relationship is valid in hierarchy_users
UPDATE `coupons` c
JOIN `retailers` r ON c.retailer_id = r.id
JOIN `hierarchy_users` h ON r.bsm_id = h.id
SET c.bsm_id = r.bsm_id
WHERE c.bsm_id IS NULL;

-- 4. Add foreign key constraint referencing hierarchy_users(id)
ALTER TABLE `coupons`
ADD CONSTRAINT `fk_coupons_bsm`
FOREIGN KEY (`bsm_id`) REFERENCES `hierarchy_users` (`id`)
ON DELETE SET NULL;
