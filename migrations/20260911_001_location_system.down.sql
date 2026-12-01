-- Migration: 20260911_001_location_system.down.sql
-- Description: Rollback location system schema changes

-- 1. Remove foreign key and column from coupons
SET @exist_cpn_fk := (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS 
  WHERE TABLE_SCHEMA = DATABASE() 
    AND TABLE_NAME = 'coupons' 
    AND CONSTRAINT_NAME = 'fk_coupons_location'
);
SET @sql_drop_cpn_fk := IF(@exist_cpn_fk > 0, 
  'ALTER TABLE `coupons` DROP FOREIGN KEY `fk_coupons_location`;', 
  'SELECT "No fk_coupons_location";'
);
PREPARE stmt_drop_cpn_fk FROM @sql_drop_cpn_fk;
EXECUTE stmt_drop_cpn_fk;
DEALLOCATE PREPARE stmt_drop_cpn_fk;

SET @exist_cpn_loc := (
  SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() 
    AND TABLE_NAME = 'coupons' 
    AND COLUMN_NAME = 'location_id'
);
SET @sql_drop_cpn_col := IF(@exist_cpn_loc > 0, 
  'ALTER TABLE `coupons` DROP COLUMN `location_id`;', 
  'SELECT "No coupons.location_id";'
);
PREPARE stmt_drop_cpn_col FROM @sql_drop_cpn_col;
EXECUTE stmt_drop_cpn_col;
DEALLOCATE PREPARE stmt_drop_cpn_col;

-- 2. Remove foreign key and column from retailers
SET @exist_ret_fk := (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS 
  WHERE TABLE_SCHEMA = DATABASE() 
    AND TABLE_NAME = 'retailers' 
    AND CONSTRAINT_NAME = 'fk_retailers_location'
);
SET @sql_drop_ret_fk := IF(@exist_ret_fk > 0, 
  'ALTER TABLE `retailers` DROP FOREIGN KEY `fk_retailers_location`;', 
  'SELECT "No fk_retailers_location";'
);
PREPARE stmt_drop_ret_fk FROM @sql_drop_ret_fk;
EXECUTE stmt_drop_ret_fk;
DEALLOCATE PREPARE stmt_drop_ret_fk;

SET @exist_ret_loc := (
  SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() 
    AND TABLE_NAME = 'retailers' 
    AND COLUMN_NAME = 'location_id'
);
SET @sql_drop_ret_col := IF(@exist_ret_loc > 0, 
  'ALTER TABLE `retailers` DROP COLUMN `location_id`;', 
  'SELECT "No retailers.location_id";'
);
PREPARE stmt_drop_ret_col FROM @sql_drop_ret_col;
EXECUTE stmt_drop_ret_col;
DEALLOCATE PREPARE stmt_drop_ret_col;

-- 3. Drop bsm_locations table
DROP TABLE IF EXISTS `bsm_locations`;

-- 4. Drop locations table
DROP TABLE IF EXISTS `locations`;
