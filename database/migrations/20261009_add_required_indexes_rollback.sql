-- ============================================================================
-- Rollback Migration: 20261009_add_required_indexes_rollback.sql
-- Project: Dhanlakshmi Mahaevents Admin Panel
-- Description: Safely drops composite index idx_coupons_created_at if rollback is required.
-- Safety: Non-destructive to coupon table data
-- ============================================================================

SET @existCouponsCreatedIdx := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE table_schema = DATABASE()
    AND table_name = 'coupons'
    AND index_name = 'idx_coupons_created_at'
);

SET @sqlDropCouponsCreatedIdx := IF(
  @existCouponsCreatedIdx > 0,
  "DROP INDEX `idx_coupons_created_at` ON `coupons`",
  "SELECT 'Index idx_coupons_created_at does not exist, skipping drop' AS status"
);

PREPARE stmtDropCouponsCreatedIdx FROM @sqlDropCouponsCreatedIdx;
EXECUTE stmtDropCouponsCreatedIdx;
DEALLOCATE PREPARE stmtDropCouponsCreatedIdx;
