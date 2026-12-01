-- Migration: 20260913_004_manual_retailer_payment.up.sql
-- Description: Platform payment settings, manual retailer payments, and additive transaction fields.
-- Target Database: MariaDB 11.8.9 / MySQL 5.7+ Compatible (utf8mb4_unicode_ci / InnoDB)
--
-- Features:
-- 1. platform_payment_settings: Stores active platform bank & UPI QR configuration
--    (Pre-seeded with verified customer-facing platform bank details from repository history).
-- 2. manual_retailer_payments: Stores manual payment submissions, UTR, payment proof, audit review.
--    (Foreign key uses ON DELETE RESTRICT to protect financial audit history).
-- 3. retailers.transaction_id: Synchronized compatibility/quick-lookup column.
-- 4. retailers.payment_method: Tracks 'RAZORPAY' (default) vs 'MANUAL'.

-- ----------------------------------------------------------------------------
-- 1. Table: platform_payment_settings
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `platform_payment_settings` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `upi_id` VARCHAR(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `beneficiary_name` VARCHAR(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `bank_name` VARCHAR(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `account_number` VARCHAR(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ifsc_code` VARCHAR(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `branch_name` VARCHAR(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `qr_code_string` TEXT COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `qr_code_path` VARCHAR(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` ENUM('Active', 'Inactive') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Active',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_platform_payment_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Seed platform_payment_settings with verified historical platform bank details
-- Source: uploads/src/pages/RegistrationPage.tsx:1703-1736
-- ----------------------------------------------------------------------------
INSERT INTO `platform_payment_settings` (
  `upi_id`,
  `beneficiary_name`,
  `bank_name`,
  `account_number`,
  `ifsc_code`,
  `branch_name`,
  `qr_code_string`,
  `status`
)
SELECT
  '8983889883@iob',
  'DHANLAKSHMI MAHAEVENTS',
  'Indian Overseas Bank',
  '198602000006060',
  'IOBA0001986',
  'Shreepur',
  'upi://pay?pa=8983889883@iob&pn=DHANLAKSHMI%20MAHAEVENTS',
  'Active'
WHERE NOT EXISTS (
  SELECT 1 FROM `platform_payment_settings` WHERE `upi_id` = '8983889883@iob'
);

-- ----------------------------------------------------------------------------
-- 3. Additive Columns to retailers table (transaction_id, payment_method)
-- ----------------------------------------------------------------------------
SET @existTxnId := (
  SELECT COUNT(*) 
  FROM information_schema.COLUMNS 
  WHERE table_schema = DATABASE() 
    AND table_name = 'retailers' 
    AND column_name = 'transaction_id'
);

SET @sqlTxnId := IF(
  @existTxnId = 0, 
  'ALTER TABLE `retailers` ADD COLUMN `transaction_id` VARCHAR(100) NULL AFTER `payment_proof`', 
  'SELECT 1'
);

PREPARE stmtTxnId FROM @sqlTxnId;
EXECUTE stmtTxnId;
DEALLOCATE PREPARE stmtTxnId;

SET @existPayMethod := (
  SELECT COUNT(*) 
  FROM information_schema.COLUMNS 
  WHERE table_schema = DATABASE() 
    AND table_name = 'retailers' 
    AND column_name = 'payment_method'
);

SET @sqlPayMethod := IF(
  @existPayMethod = 0, 
  'ALTER TABLE `retailers` ADD COLUMN `payment_method` VARCHAR(20) NOT NULL DEFAULT \'RAZORPAY\' AFTER `transaction_id`', 
  'SELECT 1'
);

PREPARE stmtPayMethod FROM @sqlPayMethod;
EXECUTE stmtPayMethod;
DEALLOCATE PREPARE stmtPayMethod;

-- ----------------------------------------------------------------------------
-- 4. Table: manual_retailer_payments
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `manual_retailer_payments` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `retailer_id` INT NOT NULL,
  `transaction_id` VARCHAR(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `payment_proof` VARCHAR(500) COLLATE utf8mb4_unicode_ci NOT NULL,
  `amount` DECIMAL(12,2) NOT NULL,
  `payment_status` ENUM('Pending', 'Paid', 'Rejected') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Pending',
  `submitted_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `reviewed_by` INT DEFAULT NULL,
  `reviewed_by_role` ENUM('ADMIN', 'BSM') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reviewed_at` TIMESTAMP NULL DEFAULT NULL,
  `rejection_reason` TEXT COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_manual_pay_retailer` (`retailer_id`),
  KEY `idx_manual_pay_status` (`payment_status`),
  KEY `idx_manual_pay_txn` (`transaction_id`),
  CONSTRAINT `fk_manual_pay_retailer` FOREIGN KEY (`retailer_id`) REFERENCES `retailers` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
