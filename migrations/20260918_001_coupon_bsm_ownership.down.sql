-- Migration: 20260918_001_coupon_bsm_ownership.down.sql
-- Description: Revert coupons.bsm_id foreign key, index, and column from coupons table.
-- Environment: MariaDB 11.8.x / MySQL 8.0 Compatible Reversible Migration

ALTER TABLE `coupons`
DROP FOREIGN KEY `fk_coupons_bsm`;

ALTER TABLE `coupons`
DROP INDEX `idx_coupons_bsm`;

ALTER TABLE `coupons`
DROP COLUMN `bsm_id`;
