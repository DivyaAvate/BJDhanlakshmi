-- ============================================================
-- DHANLAKSHMI MAHAEVENTS — PHASE H2
-- MIGRATION: 20260908_001_hierarchy_setup.down.sql
-- DESCRIPTION: Rollback hierarchy_users and retailers.bsm_id
-- ============================================================

-- 1. Drop foreign key from retailers
ALTER TABLE `retailers` DROP FOREIGN KEY IF EXISTS `fk_retailer_bsm`;

-- 2. Drop index from retailers
ALTER TABLE `retailers` DROP INDEX IF EXISTS `idx_retailer_bsm`;

-- 3. Drop column bsm_id from retailers
ALTER TABLE `retailers` DROP COLUMN IF EXISTS `bsm_id`;

-- 4. Drop hierarchy_users table (order: child table FK removed before parent table dropped)
DROP TABLE IF EXISTS `hierarchy_users`;
