-- Migration: 20260913_004_manual_retailer_payment.down.sql
-- Description: Reversible rollback for manual retailer payment tables and columns.
-- Target Database: MariaDB 11.8.9 / MySQL 5.7+ Compatible

-- 1. Drop child table manual_retailer_payments first
DROP TABLE IF EXISTS `manual_retailer_payments`;

-- 2. Drop additive columns from retailers table safely
SET @existPayMethod := (
  SELECT COUNT(*) 
  FROM information_schema.COLUMNS 
  WHERE table_schema = DATABASE() 
    AND table_name = 'retailers' 
    AND column_name = 'payment_method'
);

SET @sqlDropPayMethod := IF(
  @existPayMethod > 0, 
  'ALTER TABLE `retailers` DROP COLUMN `payment_method`', 
  'SELECT 1'
);

PREPARE stmtDropPayMethod FROM @sqlDropPayMethod;
EXECUTE stmtDropPayMethod;
DEALLOCATE PREPARE stmtDropPayMethod;

SET @existTxnId := (
  SELECT COUNT(*) 
  FROM information_schema.COLUMNS 
  WHERE table_schema = DATABASE() 
    AND table_name = 'retailers' 
    AND column_name = 'transaction_id'
);

SET @sqlDropTxnId := IF(
  @existTxnId > 0, 
  'ALTER TABLE `retailers` DROP COLUMN `transaction_id`', 
  'SELECT 1'
);

PREPARE stmtDropTxnId FROM @sqlDropTxnId;
EXECUTE stmtDropTxnId;
DEALLOCATE PREPARE stmtDropTxnId;

-- 3. Drop platform_payment_settings
DROP TABLE IF EXISTS `platform_payment_settings`;
