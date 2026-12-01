-- Phase H4.7 Migration: Hierarchy Email + PIN authentication & auto-generated role names (DOWN)
-- Reverts unique email index and restores phone column to NOT NULL.

ALTER TABLE `hierarchy_users`
  DROP INDEX `idx_hierarchy_users_name`,
  DROP INDEX `idx_hierarchy_users_email`,
  MODIFY COLUMN `phone` varchar(20) NOT NULL;
