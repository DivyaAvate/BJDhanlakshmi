-- Migration: 20260914_001_admin_payment_method_settings.up.sql
-- Description: Add registration_payment_method to platform_payment_settings and historical snapshot columns to manual_retailer_payments.
-- Target Database: MariaDB 11.8.9 / MySQL 5.7+ Compatible (utf8mb4_unicode_ci / InnoDB)

-- ----------------------------------------------------------------------------
-- 1. Add registration_payment_method to platform_payment_settings
-- Preferred values: 'RAZORPAY', 'MANUAL', 'BOTH' (Default: 'BOTH')
-- ----------------------------------------------------------------------------
SET @existPayMethodSetting := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'platform_payment_settings'
    AND column_name = 'registration_payment_method'
);

SET @sqlPayMethodSetting := IF(
  @existPayMethodSetting = 0,
  "ALTER TABLE `platform_payment_settings` ADD COLUMN `registration_payment_method` ENUM('RAZORPAY', 'MANUAL', 'BOTH') NOT NULL DEFAULT 'BOTH' AFTER `id`",
  "SELECT 1"
);

PREPARE stmtPayMethodSetting FROM @sqlPayMethodSetting;
EXECUTE stmtPayMethodSetting;
DEALLOCATE PREPARE stmtPayMethodSetting;

-- ----------------------------------------------------------------------------
-- 2. Add historical snapshot columns to manual_retailer_payments
-- Ensures historical payment submissions remain strictly immutable when Admin edits platform settings
-- ----------------------------------------------------------------------------
SET @existSnapBank := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'manual_retailer_payments'
    AND column_name = 'bank_name_snapshot'
);

SET @sqlSnapBank := IF(
  @existSnapBank = 0,
  "ALTER TABLE `manual_retailer_payments` ADD COLUMN `bank_name_snapshot` VARCHAR(255) NULL",
  "SELECT 1"
);
PREPARE stmtSnapBank FROM @sqlSnapBank;
EXECUTE stmtSnapBank;
DEALLOCATE PREPARE stmtSnapBank;

SET @existSnapAcc := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'manual_retailer_payments'
    AND column_name = 'account_number_snapshot'
);

SET @sqlSnapAcc := IF(
  @existSnapAcc = 0,
  "ALTER TABLE `manual_retailer_payments` ADD COLUMN `account_number_snapshot` VARCHAR(100) NULL",
  "SELECT 1"
);
PREPARE stmtSnapAcc FROM @sqlSnapAcc;
EXECUTE stmtSnapAcc;
DEALLOCATE PREPARE stmtSnapAcc;

SET @existSnapIfsc := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'manual_retailer_payments'
    AND column_name = 'ifsc_code_snapshot'
);

SET @sqlSnapIfsc := IF(
  @existSnapIfsc = 0,
  "ALTER TABLE `manual_retailer_payments` ADD COLUMN `ifsc_code_snapshot` VARCHAR(50) NULL",
  "SELECT 1"
);
PREPARE stmtSnapIfsc FROM @sqlSnapIfsc;
EXECUTE stmtSnapIfsc;
DEALLOCATE PREPARE stmtSnapIfsc;

SET @existSnapUpi := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'manual_retailer_payments'
    AND column_name = 'upi_id_snapshot'
);

SET @sqlSnapUpi := IF(
  @existSnapUpi = 0,
  "ALTER TABLE `manual_retailer_payments` ADD COLUMN `upi_id_snapshot` VARCHAR(100) NULL",
  "SELECT 1"
);
PREPARE stmtSnapUpi FROM @sqlSnapUpi;
EXECUTE stmtSnapUpi;
DEALLOCATE PREPARE stmtSnapUpi;

SET @existSnapSettingsId := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'manual_retailer_payments'
    AND column_name = 'payment_settings_id'
);

SET @sqlSnapSettingsId := IF(
  @existSnapSettingsId = 0,
  "ALTER TABLE `manual_retailer_payments` ADD COLUMN `payment_settings_id` INT NULL",
  "SELECT 1"
);
PREPARE stmtSnapSettingsId FROM @sqlSnapSettingsId;
EXECUTE stmtSnapSettingsId;
DEALLOCATE PREPARE stmtSnapSettingsId;

-- ----------------------------------------------------------------------------
-- 3. Ensure single authoritative active row invariant in platform_payment_settings
-- ----------------------------------------------------------------------------
UPDATE `platform_payment_settings`
SET `registration_payment_method` = 'BOTH'
WHERE `registration_payment_method` IS NULL OR `registration_payment_method` = '';
