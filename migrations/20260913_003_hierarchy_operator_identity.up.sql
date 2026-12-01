-- Migration: 20260913_003_hierarchy_operator_identity.up.sql
-- Description: Add full_name column to hierarchy_users for real operator's name.
-- Target Database: MariaDB 11.8.9 / MySQL 8.0+ Compatible
-- Canonical Mapping:
--   hierarchy_users.name          = generated system name (Diamond, Platinum1, etc.)
--   hierarchy_users.full_name     = real operator person name (e.g. Rahul Sharma)
--   hierarchy_users.phone         = canonical mobile / login identifier (unique index preserved)
--   hierarchy_users.email         = optional email (unique index preserved)
--   hierarchy_users.password_hash = bcrypt hash of 4-digit PIN

SET @existFullName := (
  SELECT COUNT(*) 
  FROM information_schema.COLUMNS 
  WHERE table_schema = DATABASE() 
    AND table_name = 'hierarchy_users' 
    AND column_name = 'full_name'
);

SET @sqlFullName := IF(
  @existFullName = 0, 
  'ALTER TABLE `hierarchy_users` ADD COLUMN `full_name` VARCHAR(255) NULL AFTER `name`', 
  'SELECT 1'
);

PREPARE stmtFullName FROM @sqlFullName;
EXECUTE stmtFullName;
DEALLOCATE PREPARE stmtFullName;
