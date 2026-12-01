-- Migration: 20261003_001_payment_details_visibility.up.sql
-- Description: Add show_qr_code and show_upi_id columns to platform_payment_settings to independently control visibility on user-facing pages.
-- Target Database: MariaDB 11.8.9 / MySQL 5.7+ Compatible (utf8mb4_unicode_ci / InnoDB)

-- ----------------------------------------------------------------------------
-- 1. Add show_qr_code to platform_payment_settings
-- Default: 1 (true = show QR code on user-facing payment pages)
-- ----------------------------------------------------------------------------
SET @existShowQr := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'platform_payment_settings'
    AND column_name = 'show_qr_code'
);

SET @sqlShowQr := IF(
  @existShowQr = 0,
  "ALTER TABLE `platform_payment_settings` ADD COLUMN `show_qr_code` TINYINT(1) NOT NULL DEFAULT 1 AFTER `qr_code_path`",
  "SELECT 1"
);

PREPARE stmtShowQr FROM @sqlShowQr;
EXECUTE stmtShowQr;
DEALLOCATE PREPARE stmtShowQr;

-- ----------------------------------------------------------------------------
-- 2. Add show_upi_id to platform_payment_settings
-- Default: 1 (true = show UPI ID on user-facing payment pages)
-- ----------------------------------------------------------------------------
SET @existShowUpi := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'platform_payment_settings'
    AND column_name = 'show_upi_id'
);

SET @sqlShowUpi := IF(
  @existShowUpi = 0,
  "ALTER TABLE `platform_payment_settings` ADD COLUMN `show_upi_id` TINYINT(1) NOT NULL DEFAULT 1 AFTER `show_qr_code`",
  "SELECT 1"
);

PREPARE stmtShowUpi FROM @sqlShowUpi;
EXECUTE stmtShowUpi;
DEALLOCATE PREPARE stmtShowUpi;

-- ----------------------------------------------------------------------------
-- 3. Ensure existing active rows default to visible (1 / true)
-- Ensures existing payment behavior remains completely unchanged after migration
-- ----------------------------------------------------------------------------
UPDATE `platform_payment_settings`
SET `show_qr_code` = 1
WHERE `show_qr_code` IS NULL;

UPDATE `platform_payment_settings`
SET `show_upi_id` = 1
WHERE `show_upi_id` IS NULL;
