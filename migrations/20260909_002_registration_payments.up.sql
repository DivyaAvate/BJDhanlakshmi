-- Migration: 20260909_002_registration_payments.up.sql
-- Description: Create registration_payments table for unified Razorpay payment tracking

CREATE TABLE IF NOT EXISTS `registration_payments` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `razorpay_order_id` VARCHAR(100) NOT NULL,
  `razorpay_payment_id` VARCHAR(100) DEFAULT NULL,
  `razorpay_signature` VARCHAR(255) DEFAULT NULL,
  `package_id` INT NOT NULL,
  `bsm_id` INT NOT NULL,
  `flow_type` ENUM('NORMAL', 'BSM_LINK', 'ADMIN') NOT NULL,
  `amount` DECIMAL(12, 2) NOT NULL,
  `currency` VARCHAR(10) NOT NULL DEFAULT 'INR',
  `status` ENUM('CREATED', 'PAID', 'FAILED') NOT NULL DEFAULT 'CREATED',
  `registration_payload` LONGTEXT NOT NULL,
  `retailer_id` INT DEFAULT NULL,
  `invoice_id` INT DEFAULT NULL,
  `attempt_count` INT NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `finalized_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_reg_payments_order` (`razorpay_order_id`),
  KEY `idx_reg_payments_payment` (`razorpay_payment_id`),
  KEY `idx_reg_payments_retailer` (`retailer_id`),
  KEY `idx_reg_payments_bsm` (`bsm_id`),
  KEY `idx_reg_payments_status` (`status`),
  CONSTRAINT `fk_reg_payment_package` FOREIGN KEY (`package_id`) REFERENCES `event_packages` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_reg_payment_bsm` FOREIGN KEY (`bsm_id`) REFERENCES `hierarchy_users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
