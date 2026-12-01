-- Phase H4.7 Migration: Hierarchy Auth & Auto-generated Role Names (UP)
-- Modifies phone to be nullable, adds unique index on email, and adds unique index on name.

ALTER TABLE `hierarchy_users` 
  MODIFY COLUMN `phone` varchar(20) NULL;

-- Conditionally add email unique index if not present
SET @existEmail := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'hierarchy_users' AND index_name = 'idx_hierarchy_users_email');
SET @sqlEmail := IF(@existEmail = 0, 'ALTER TABLE `hierarchy_users` ADD UNIQUE KEY `idx_hierarchy_users_email` (`email`)', 'SELECT 1');
PREPARE stmtEmail FROM @sqlEmail;
EXECUTE stmtEmail;
DEALLOCATE PREPARE stmtEmail;

-- Conditionally add name unique index if not present
SET @existName := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'hierarchy_users' AND index_name = 'idx_hierarchy_users_name');
SET @sqlName := IF(@existName = 0, 'ALTER TABLE `hierarchy_users` ADD UNIQUE KEY `idx_hierarchy_users_name` (`name`)', 'SELECT 1');
PREPARE stmtName FROM @sqlName;
EXECUTE stmtName;
DEALLOCATE PREPARE stmtName;
