-- Migration: 20261004_001_customer_unique_loan_and_phone.up.sql
-- Description: Add loan_number column and unique index to customers table for global customer loan uniqueness.
-- Target Database: MariaDB 11.8.9 / MySQL 8.0+ Compatible (utf8mb4_unicode_ci / InnoDB)

-- ----------------------------------------------------------------------------
-- 1. Add loan_number column to customers table (if not exists)
-- ----------------------------------------------------------------------------
SET @existLoanCol := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'customers'
    AND column_name = 'loan_number'
);

SET @sqlLoanCol := IF(
  @existLoanCol = 0,
  "ALTER TABLE `customers` ADD COLUMN `loan_number` VARCHAR(100) NULL DEFAULT NULL AFTER `mobile`",
  "SELECT 1"
);

PREPARE stmtLoanCol FROM @sqlLoanCol;
EXECUTE stmtLoanCol;
DEALLOCATE PREPARE stmtLoanCol;

-- ----------------------------------------------------------------------------
-- 2. Add UNIQUE constraint/index on customers(loan_number)
-- ----------------------------------------------------------------------------
SET @existLoanIdx := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE table_schema = DATABASE()
    AND table_name = 'customers'
    AND index_name = 'uq_customers_loan_number'
);

SET @sqlLoanIdx := IF(
  @existLoanIdx = 0,
  "ALTER TABLE `customers` ADD UNIQUE KEY `uq_customers_loan_number` (`loan_number`)",
  "SELECT 1"
);

PREPARE stmtLoanIdx FROM @sqlLoanIdx;
EXECUTE stmtLoanIdx;
DEALLOCATE PREPARE stmtLoanIdx;

-- ----------------------------------------------------------------------------
-- 3. Ensure index exists on customers(mobile) for fast uniqueness queries
-- Note: UNIQUE KEY uq_customers_mobile should only be applied after the
-- 11 historical duplicate mobile numbers are resolved by production administrators.
-- ----------------------------------------------------------------------------
SET @existMobileIdx := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE table_schema = DATABASE()
    AND table_name = 'customers'
    AND index_name = 'idx_customers_mobile'
);

SET @sqlMobileIdx := IF(
  @existMobileIdx = 0,
  "CREATE INDEX `idx_customers_mobile` ON `customers` (`mobile`)",
  "SELECT 1"
);

PREPARE stmtMobileIdx FROM @sqlMobileIdx;
EXECUTE stmtMobileIdx;
DEALLOCATE PREPARE stmtMobileIdx;
