-- Migration: 20261010_001_zsm_independent_payment_settings.up.sql
-- Description: Create dedicated zsm_payment_settings table for ZSM-wise independent payment configuration
-- Platform: MySQL 8.0+ and MariaDB 11.8+ compatible

CREATE TABLE IF NOT EXISTS `zsm_payment_settings` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `zsm_id` INT NOT NULL,
  `payment_mode` ENUM('MANUAL', 'RAZORPAY', 'BOTH', 'NONE') NOT NULL DEFAULT 'NONE',
  
  -- Manual Payment Settings
  `manual_payment_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `beneficiary_name` VARCHAR(255) DEFAULT NULL,
  `bank_name` VARCHAR(255) DEFAULT NULL,
  `account_number` VARCHAR(100) DEFAULT NULL,
  `ifsc_code` VARCHAR(50) DEFAULT NULL,
  `branch_name` VARCHAR(255) DEFAULT NULL,
  `account_type` VARCHAR(50) DEFAULT NULL,
  `upi_id` VARCHAR(100) DEFAULT NULL,
  `upi_uri` VARCHAR(500) DEFAULT NULL,
  `payment_instructions` TEXT DEFAULT NULL,
  
  -- QR Code Settings
  `qr_display_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `qr_code_path` VARCHAR(500) DEFAULT NULL,
  `show_upi_id` TINYINT(1) NOT NULL DEFAULT 1,
  
  -- Razorpay Settings
  `razorpay_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `razorpay_key_id` VARCHAR(255) DEFAULT NULL,
  `razorpay_secret_encrypted` TEXT DEFAULT NULL,
  `razorpay_secret_iv` VARCHAR(64) DEFAULT NULL,
  `razorpay_secret_tag` VARCHAR(64) DEFAULT NULL,
  `razorpay_webhook_secret` VARCHAR(255) DEFAULT NULL,
  
  -- Status & Audit
  `status` ENUM('Configured', 'Partially Configured', 'Not Configured') NOT NULL DEFAULT 'Not Configured',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by_admin_id` INT DEFAULT NULL,
  
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_zsm_payment_settings_zsm` (`zsm_id`),
  KEY `idx_zsm_payment_settings_status` (`status`),
  KEY `idx_zsm_payment_settings_mode` (`payment_mode`),
  CONSTRAINT `fk_zsm_payment_settings_zsm` FOREIGN KEY (`zsm_id`) REFERENCES `hierarchy_users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Initialize default safe unconfigured records for all existing Diamond (ZSM) accounts
INSERT IGNORE INTO `zsm_payment_settings` (`zsm_id`, `payment_mode`, `manual_payment_enabled`, `qr_display_enabled`, `razorpay_enabled`, `status`)
SELECT `id`, 'NONE', 0, 0, 0, 'Not Configured'
FROM `hierarchy_users`
WHERE `role` = 'ZSM';
