-- Migration: 20260914_002_manual_coupon_purchases.up.sql
-- Description: Extend coupon_purchases to support manual single-coupon payments, admin review, and historical bank snapshot.
-- Target Database: MariaDB 11.8.9 / MySQL 5.7+ Compatible (utf8mb4_unicode_ci / InnoDB)

-- 1. Modify payment_status to support 'PENDING', 'SUCCESS' (Razorpay), 'PAID' (Admin Approved Manual), 'FAILED', 'REJECTED'
ALTER TABLE `coupon_purchases`
  MODIFY COLUMN `payment_status` ENUM('PENDING', 'SUCCESS', 'PAID', 'FAILED', 'REJECTED') NOT NULL DEFAULT 'PENDING';

-- 2. Add payment_method column ('RAZORPAY', 'MANUAL')
SET @existPayMethod := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'coupon_purchases'
    AND column_name = 'payment_method'
);

SET @sqlPayMethod := IF(
  @existPayMethod = 0,
  "ALTER TABLE `coupon_purchases` ADD COLUMN `payment_method` ENUM('RAZORPAY', 'MANUAL') NOT NULL DEFAULT 'RAZORPAY' AFTER `total_amount`",
  "SELECT 1"
);
PREPARE stmtPayMethod FROM @sqlPayMethod;
EXECUTE stmtPayMethod;
DEALLOCATE PREPARE stmtPayMethod;

-- 3. Add transaction_id (UTR / Transaction Reference)
SET @existTxId := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'coupon_purchases'
    AND column_name = 'transaction_id'
);

SET @sqlTxId := IF(
  @existTxId = 0,
  "ALTER TABLE `coupon_purchases` ADD COLUMN `transaction_id` VARCHAR(100) NULL AFTER `razorpay_signature`",
  "SELECT 1"
);
PREPARE stmtTxId FROM @sqlTxId;
EXECUTE stmtTxId;
DEALLOCATE PREPARE stmtTxId;

-- 4. Add payment_proof (Safe URL to uploaded proof)
SET @existProof := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'coupon_purchases'
    AND column_name = 'payment_proof'
);

SET @sqlProof := IF(
  @existProof = 0,
  "ALTER TABLE `coupon_purchases` ADD COLUMN `payment_proof` VARCHAR(500) NULL AFTER `transaction_id`",
  "SELECT 1"
);
PREPARE stmtProof FROM @sqlProof;
EXECUTE stmtProof;
DEALLOCATE PREPARE stmtProof;

-- 5. Add rejection_reason
SET @existRejReason := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'coupon_purchases'
    AND column_name = 'rejection_reason'
);

SET @sqlRejReason := IF(
  @existRejReason = 0,
  "ALTER TABLE `coupon_purchases` ADD COLUMN `rejection_reason` TEXT NULL AFTER `payment_status`",
  "SELECT 1"
);
PREPARE stmtRejReason FROM @sqlRejReason;
EXECUTE stmtRejReason;
DEALLOCATE PREPARE stmtRejReason;

-- 6. Add reviewed_by and reviewed_at
SET @existRevBy := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'coupon_purchases'
    AND column_name = 'reviewed_by'
);

SET @sqlRevBy := IF(
  @existRevBy = 0,
  "ALTER TABLE `coupon_purchases` ADD COLUMN `reviewed_by` INT NULL AFTER `rejection_reason`, ADD COLUMN `reviewed_at` TIMESTAMP NULL AFTER `reviewed_by`",
  "SELECT 1"
);
PREPARE stmtRevBy FROM @sqlRevBy;
EXECUTE stmtRevBy;
DEALLOCATE PREPARE stmtRevBy;

-- 7. Add Historical Snapshot Columns
SET @existSnapSettingsId := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'coupon_purchases'
    AND column_name = 'payment_settings_id'
);

SET @sqlSnapSettingsId := IF(
  @existSnapSettingsId = 0,
  "ALTER TABLE `coupon_purchases` ADD COLUMN `payment_settings_id` INT NULL AFTER `reviewed_at`",
  "SELECT 1"
);
PREPARE stmtSnapSettingsId FROM @sqlSnapSettingsId;
EXECUTE stmtSnapSettingsId;
DEALLOCATE PREPARE stmtSnapSettingsId;

SET @existSnapBank := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'coupon_purchases'
    AND column_name = 'bank_name_snapshot'
);

SET @sqlSnapBank := IF(
  @existSnapBank = 0,
  "ALTER TABLE `coupon_purchases` ADD COLUMN `bank_name_snapshot` VARCHAR(255) NULL AFTER `payment_settings_id`",
  "SELECT 1"
);
PREPARE stmtSnapBank FROM @sqlSnapBank;
EXECUTE stmtSnapBank;
DEALLOCATE PREPARE stmtSnapBank;

SET @existSnapAcc := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'coupon_purchases'
    AND column_name = 'account_number_snapshot'
);

SET @sqlSnapAcc := IF(
  @existSnapAcc = 0,
  "ALTER TABLE `coupon_purchases` ADD COLUMN `account_number_snapshot` VARCHAR(100) NULL AFTER `bank_name_snapshot`",
  "SELECT 1"
);
PREPARE stmtSnapAcc FROM @sqlSnapAcc;
EXECUTE stmtSnapAcc;
DEALLOCATE PREPARE stmtSnapAcc;

-- IFSC Snapshot
SET @existSnapIfsc := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'coupon_purchases'
    AND column_name = 'ifsc_code_snapshot'
);

SET @sqlSnapIfsc := IF(
  @existSnapIfsc = 0,
  "ALTER TABLE `coupon_purchases` ADD COLUMN `ifsc_code_snapshot` VARCHAR(50) NULL AFTER `account_number_snapshot`",
  "SELECT 1"
);
PREPARE stmtSnapIfsc FROM @sqlSnapIfsc;
EXECUTE stmtSnapIfsc;
DEALLOCATE PREPARE stmtSnapIfsc;

-- UPI ID Snapshot
SET @existSnapUpi := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'coupon_purchases'
    AND column_name = 'upi_id_snapshot'
);

SET @sqlSnapUpi := IF(
  @existSnapUpi = 0,
  "ALTER TABLE `coupon_purchases` ADD COLUMN `upi_id_snapshot` VARCHAR(100) NULL AFTER `ifsc_code_snapshot`",
  "SELECT 1"
);
PREPARE stmtSnapUpi FROM @sqlSnapUpi;
EXECUTE stmtSnapUpi;
DEALLOCATE PREPARE stmtSnapUpi;

-- Beneficiary Name Snapshot
SET @existSnapBeneficiary := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'coupon_purchases'
    AND column_name = 'beneficiary_name_snapshot'
);

SET @sqlSnapBeneficiary := IF(
  @existSnapBeneficiary = 0,
  "ALTER TABLE `coupon_purchases` ADD COLUMN `beneficiary_name_snapshot` VARCHAR(255) NULL AFTER `upi_id_snapshot`",
  "SELECT 1"
);
PREPARE stmtSnapBeneficiary FROM @sqlSnapBeneficiary;
EXECUTE stmtSnapBeneficiary;
DEALLOCATE PREPARE stmtSnapBeneficiary;

-- QR Code Snapshot
SET @existSnapQr := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'coupon_purchases'
    AND column_name = 'qr_code_snapshot'
);

SET @sqlSnapQr := IF(
  @existSnapQr = 0,
  "ALTER TABLE `coupon_purchases` ADD COLUMN `qr_code_snapshot` VARCHAR(500) NULL AFTER `beneficiary_name_snapshot`",
  "SELECT 1"
);
PREPARE stmtSnapQr FROM @sqlSnapQr;
EXECUTE stmtSnapQr;
DEALLOCATE PREPARE stmtSnapQr;

-- 8. Add Index on payment_method
SET @existIdxPayMethod := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE table_schema = DATABASE()
    AND table_name = 'coupon_purchases'
    AND index_name = 'idx_payment_method'
);

SET @sqlIdxPayMethod := IF(
  @existIdxPayMethod = 0,
  "ALTER TABLE `coupon_purchases` ADD INDEX `idx_payment_method` (`payment_method`)",
  "SELECT 1"
);
PREPARE stmtIdxPayMethod FROM @sqlIdxPayMethod;
EXECUTE stmtIdxPayMethod;
DEALLOCATE PREPARE stmtIdxPayMethod;
