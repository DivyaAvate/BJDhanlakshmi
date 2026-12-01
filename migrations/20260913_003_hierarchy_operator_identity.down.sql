-- Migration: 20260913_003_hierarchy_operator_identity.down.sql
-- Description: Rollback full_name column from hierarchy_users.
-- Target Database: MariaDB 11.8.9 / MySQL 8.0+ Compatible

SET @existFullName := (
  SELECT COUNT(*) 
  FROM information_schema.COLUMNS 
  WHERE table_schema = DATABASE() 
    AND table_name = 'hierarchy_users' 
    AND column_name = 'full_name'
);

SET @sqlDropFullName := IF(
  @existFullName > 0, 
  'ALTER TABLE `hierarchy_users` DROP COLUMN `full_name`', 
  'SELECT 1'
);

PREPARE stmtDropFullName FROM @sqlDropFullName;
EXECUTE stmtDropFullName;
DEALLOCATE PREPARE stmtDropFullName;
