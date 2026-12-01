-- Migration: 20261009_001_coupons_inventory_performance_index.down.sql
-- Description: Drop composite index idx_coupons_created_at from coupons table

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
  "SELECT 1"
);

PREPARE stmtDropCouponsCreatedIdx FROM @sqlDropCouponsCreatedIdx;
EXECUTE stmtDropCouponsCreatedIdx;
DEALLOCATE PREPARE stmtDropCouponsCreatedIdx;
