-- Migration: 20260913_001_single_coupon_settings.up.sql
-- Description: Create single_coupon_settings table, seed default active configuration, and ensure coupon_purchases.package_id is nullable.

CREATE TABLE IF NOT EXISTS `single_coupon_settings` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `price` DECIMAL(10,2) NOT NULL DEFAULT 150.00,
  `gst_applicable` TINYINT(1) NOT NULL DEFAULT 1,
  `gst_rate` DECIMAL(5,2) NOT NULL DEFAULT 18.00,
  `status` ENUM('Active','Inactive') NOT NULL DEFAULT 'Active',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Deterministic/idempotent seed of initial configuration
INSERT INTO `single_coupon_settings` (`id`, `price`, `gst_applicable`, `gst_rate`, `status`)
SELECT 1, 150.00, 1, 18.00, 'Active'
WHERE NOT EXISTS (SELECT 1 FROM `single_coupon_settings` WHERE `id` = 1);

-- Ensure coupon_purchases.package_id is nullable safely for independent coupon purchases
ALTER TABLE `coupon_purchases` MODIFY COLUMN `package_id` INT NULL DEFAULT NULL;
