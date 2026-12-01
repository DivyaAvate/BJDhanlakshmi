-- Migration: 20260914_001_admin_payment_method_settings.down.sql
-- Description: Rollback registration_payment_method and manual_retailer_payments snapshot columns.
-- Target Database: MariaDB 11.8.9 / MySQL 5.7+ Compatible

-- 1. Drop registration_payment_method from platform_payment_settings
SET @existPayMethodSetting := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'platform_payment_settings'
    AND column_name = 'registration_payment_method'
);

SET @sqlDropPayMethod := IF(
  @existPayMethodSetting > 0,
  "ALTER TABLE `platform_payment_settings` DROP COLUMN `registration_payment_method`",
  "SELECT 1"
);

PREPARE stmtDropPayMethod FROM @sqlDropPayMethod;
EXECUTE stmtDropPayMethod;
DEALLOCATE PREPARE stmtDropPayMethod;

-- 2. Drop snapshot columns from manual_retailer_payments
SET @existSnapBank := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'manual_retailer_payments'
    AND column_name = 'bank_name_snapshot'
);

SET @sqlDropSnapBank := IF(
  @existSnapBank > 0,
  "ALTER TABLE `manual_retailer_payments` DROP COLUMN `bank_name_snapshot`",
  "SELECT 1"
);
PREPARE stmtDropSnapBank FROM @sqlDropSnapBank;
EXECUTE stmtDropSnapBank;
DEALLOCATE PREPARE stmtDropSnapBank;

SET @existSnapAcc := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'manual_retailer_payments'
    AND column_name = 'account_number_snapshot'
);
SET @sqlDropSnapAcc := IF(
  @existSnapAcc > 0,
  "ALTER TABLE `manual_retailer_payments` DROP COLUMN `account_number_snapshot`",
  "SELECT 1"
);
PREPARE stmtDropSnapAcc FROM @sqlDropSnapAcc;
EXECUTE stmtDropSnapAcc;
DEALLOCATE PREPARE stmtDropSnapAcc;

SET @existSnapIfsc := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'manual_retailer_payments'
    AND column_name = 'ifsc_code_snapshot'
);
SET @sqlDropSnapIfsc := IF(
  @existSnapIfsc > 0,
  "ALTER TABLE `manual_retailer_payments` DROP COLUMN `ifsc_code_snapshot`",
  "SELECT 1"
);
PREPARE stmtDropSnapIfsc FROM @sqlDropSnapIfsc;
EXECUTE stmtDropSnapIfsc;
DEALLOCATE PREPARE stmtDropSnapIfsc;

SET @existSnapUpi := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'manual_retailer_payments'
    AND column_name = 'upi_id_snapshot'
);
SET @sqlDropSnapUpi := IF(
  @existSnapUpi > 0,
  "ALTER TABLE `manual_retailer_payments` DROP COLUMN `upi_id_snapshot`",
  "SELECT 1"
);
PREPARE stmtDropSnapUpi FROM @sqlDropSnapUpi;
EXECUTE stmtDropSnapUpi;
DEALLOCATE PREPARE stmtDropSnapUpi;

SET @existSnapSettingsId := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'manual_retailer_payments'
    AND column_name = 'payment_settings_id'
);
SET @sqlDropSnapSettingsId := IF(
  @existSnapSettingsId > 0,
  "ALTER TABLE `manual_retailer_payments` DROP COLUMN `payment_settings_id`",
  "SELECT 1"
);
PREPARE stmtDropSnapSettingsId FROM @sqlDropSnapSettingsId;
EXECUTE stmtDropSnapSettingsId;
DEALLOCATE PREPARE stmtDropSnapSettingsId;
