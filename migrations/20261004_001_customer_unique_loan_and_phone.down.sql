-- Migration: 20261004_001_customer_unique_loan_and_phone.down.sql
-- Description: Revert customer unique loan number additions.
-- Target Database: MariaDB 11.8.9 / MySQL 8.0+ Compatible (utf8mb4_unicode_ci / InnoDB)

-- ----------------------------------------------------------------------------
-- 1. Drop UNIQUE constraint/index on customers(loan_number) if exists
-- ----------------------------------------------------------------------------
SET @existLoanIdx := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE table_schema = DATABASE()
    AND table_name = 'customers'
    AND index_name = 'uq_customers_loan_number'
);

SET @sqlDropLoanIdx := IF(
  @existLoanIdx > 0,
  "ALTER TABLE `customers` DROP INDEX `uq_customers_loan_number`",
  "SELECT 1"
);

PREPARE stmtDropLoanIdx FROM @sqlDropLoanIdx;
EXECUTE stmtDropLoanIdx;
DEALLOCATE PREPARE stmtDropLoanIdx;

-- ----------------------------------------------------------------------------
-- 2. Drop loan_number column from customers table if exists
-- ----------------------------------------------------------------------------
SET @existLoanCol := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE()
    AND table_name = 'customers'
    AND column_name = 'loan_number'
);

SET @sqlDropLoanCol := IF(
  @existLoanCol > 0,
  "ALTER TABLE `customers` DROP COLUMN `loan_number`",
  "SELECT 1"
);

PREPARE stmtDropLoanCol FROM @sqlDropLoanCol;
EXECUTE stmtDropLoanCol;
DEALLOCATE PREPARE stmtDropLoanCol;
