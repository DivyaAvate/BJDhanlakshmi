-- Migration: 20260909_001_event_packages.up.sql
-- Description: Create event_packages table and link to retailers and invoices

-- 1. Create event_packages table
CREATE TABLE IF NOT EXISTS `event_packages` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(100) NOT NULL,
  `registration_base_fee` DECIMAL(12, 2) NOT NULL,
  `coupon_count` INT NOT NULL DEFAULT 0,
  `is_unlimited_coupons` TINYINT(1) NOT NULL DEFAULT 0,
  `single_coupon_price` DECIMAL(10, 2) NOT NULL DEFAULT 200.00,
  `gst_applicable` TINYINT(1) NOT NULL DEFAULT 1,
  `gst_rate` DECIMAL(5, 2) NOT NULL DEFAULT 18.00,
  `is_popular` TINYINT(1) NOT NULL DEFAULT 0,
  `display_order` INT NOT NULL DEFAULT 0,
  `status` ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_package_status` (`status`),
  KEY `idx_package_order` (`display_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Seed the 6 existing business packages with their exact current values
INSERT INTO `event_packages` 
  (`name`, `registration_base_fee`, `coupon_count`, `is_unlimited_coupons`, `single_coupon_price`, `gst_applicable`, `gst_rate`, `is_popular`, `display_order`, `status`)
VALUES
  ('Starter Package', 11000.00, 40, 0, 275.00, 1, 18.00, 0, 1, 'Active'),
  ('Silver Package', 21000.00, 105, 0, 200.00, 1, 18.00, 0, 2, 'Active'),
  ('Gold Package', 51000.00, 340, 0, 150.00, 1, 18.00, 1, 3, 'Active'),
  ('Platinum Package', 100000.00, 1000, 0, 100.00, 1, 18.00, 0, 4, 'Active'),
  ('Diamond Package', 150000.00, 2000, 0, 75.00, 1, 18.00, 0, 5, 'Active'),
  ('Elite Unlimited Package', 200000.00, 3333, 1, 200.00, 1, 18.00, 0, 6, 'Active');
