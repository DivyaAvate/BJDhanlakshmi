-- ============================================================================
-- Migration: 20261203_002_winners_unique_customer.up.sql
-- Project: Dhanlakshmi Mahaevents
-- Description:
--   Database-level guarantee for "a customer can win only ONCE in the whole campaign".
--   Adds UNIQUE KEY uq_winners_customer (customer_id) on `winners`.
--   Reverted winners are moved to `winners_reverted`, so a reverted customer can win again.
--
-- PRE-CHECK (must return 0 rows before running; the ALTER fails on duplicates by design):
--   SELECT customer_id, COUNT(*) FROM winners GROUP BY customer_id HAVING COUNT(*) > 1;
--   Verified 2026-12-03: dhanlakshmi_live_local = 0 duplicates (0 rows),
--                        dhanlakshmi_local_test = 0 duplicates (680 rows).
-- Safety: Idempotent (skips if the key already exists). Non-destructive.
-- ============================================================================

SET @hasUqWinnersCustomer := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'winners' AND INDEX_NAME = 'uq_winners_customer'
);
SET @sqlUqWinnersCustomer := IF(
  @hasUqWinnersCustomer = 0,
  'ALTER TABLE `winners` ADD UNIQUE KEY `uq_winners_customer` (`customer_id`)',
  'SELECT 1'
);
PREPARE stmtUqWinnersCustomer FROM @sqlUqWinnersCustomer;
EXECUTE stmtUqWinnersCustomer;
DEALLOCATE PREPARE stmtUqWinnersCustomer;
