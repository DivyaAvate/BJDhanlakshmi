-- ============================================================================
-- Migration: 20261016_001_system_settings.up.sql
-- Description: Creates persistent system_settings table for global administrative toggles:
--              1. apply_revenue_adjustment (10% reduction in displayed revenue)
--              2. pause_operations (global registration and coupon operations lockdown)
-- ============================================================================

CREATE TABLE IF NOT EXISTS `system_settings` (
  `setting_key` VARCHAR(100) NOT NULL PRIMARY KEY,
  `setting_value` VARCHAR(255) NOT NULL,
  `description` VARCHAR(255) NULL,
  `updated_by` INT NULL,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `system_settings` (`setting_key`, `setting_value`, `description`)
VALUES 
  ('apply_revenue_adjustment', '0', 'Apply 10% Revenue Adjustment to displayed financial totals'),
  ('pause_operations', '0', 'Pause Registrations & Coupon Operations lockdown flag');
