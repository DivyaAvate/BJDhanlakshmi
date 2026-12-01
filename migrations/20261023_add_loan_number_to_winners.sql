-- ============================================================================
-- MIGRATION: Add loan_number to winners table
-- Project: B.J. Dhanlakshmi Mahaevents
-- Date: 2026-10-23
-- Description:
--   Adds a nullable VARCHAR(100) loan_number column to the winners table,
--   backfills canonical loan numbers from customers and customer_coupons,
--   and adds an index for fast previous-winner exclusion across draw levels.
--
-- Rollback Procedure:
--   To safely roll back this migration without loss of historical winner records:
--   1. DROP INDEX idx_winners_loan_number ON winners;
--   2. ALTER TABLE winners DROP COLUMN loan_number;
-- ============================================================================

-- 1. Add column loan_number if not already present
SET @col_exists = (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'winners'
    AND COLUMN_NAME = 'loan_number'
);

SET @sql_add_col = IF(
  @col_exists = 0,
  'ALTER TABLE winners ADD COLUMN loan_number VARCHAR(100) NULL AFTER coupon_id',
  'SELECT "Column loan_number already exists in winners" AS status'
);

PREPARE stmt_add_col FROM @sql_add_col;
EXECUTE stmt_add_col;
DEALLOCATE PREPARE stmt_add_col;

-- 2. Backfill loan_number from customers and customer_coupons for existing winners
UPDATE winners w
JOIN customers c ON w.customer_id = c.id
LEFT JOIN customer_coupons cc ON w.coupon_id = cc.coupon_id
SET w.loan_number = COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), ''))
WHERE w.loan_number IS NULL OR TRIM(w.loan_number) = '';

-- 3. Add index on loan_number if not already present
SET @idx_exists = (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'winners'
    AND INDEX_NAME = 'idx_winners_loan_number'
);

SET @sql_add_idx = IF(
  @idx_exists = 0,
  'CREATE INDEX idx_winners_loan_number ON winners (loan_number)',
  'SELECT "Index idx_winners_loan_number already exists" AS status'
);

PREPARE stmt_add_idx FROM @sql_add_idx;
EXECUTE stmt_add_idx;
DEALLOCATE PREPARE stmt_add_idx;
