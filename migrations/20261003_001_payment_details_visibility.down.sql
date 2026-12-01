-- Migration: 20261003_001_payment_details_visibility.down.sql
-- Description: Rollback show_qr_code and show_upi_id columns from platform_payment_settings.
-- Target Database: MariaDB 11.8.9 / MySQL 5.7+ Compatible (utf8mb4_unicode_ci / InnoDB)

-- ----------------------------------------------------------------------------
-- 1. Drop show_upi_id from platform_payment_settings
-- ----------------------------------------------------------------------------
SET @existShowUpi := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'platform_payment_settings'
    AND column_name = 'show_upi_id'
);

SET @sqlDropShowUpi := IF(
  @existShowUpi > 0,
  "ALTER TABLE `platform_payment_settings` DROP COLUMN `show_upi_id`",
  "SELECT 1"
);

PREPARE stmtDropShowUpi FROM @sqlDropShowUpi;
EXECUTE stmtDropShowUpi;
DEALLOCATE PREPARE stmtDropShowUpi;

-- ----------------------------------------------------------------------------
-- 2. Drop show_qr_code from platform_payment_settings
-- ----------------------------------------------------------------------------
SET @existShowQr := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'platform_payment_settings'
    AND column_name = 'show_qr_code'
);

SET @sqlDropShowQr := IF(
  @existShowQr > 0,
  "ALTER TABLE `platform_payment_settings` DROP COLUMN `show_qr_code`",
  "SELECT 1"
);

PREPARE stmtDropShowQr FROM @sqlDropShowQr;
EXECUTE stmtDropShowQr;
DEALLOCATE PREPARE stmtDropShowQr;
