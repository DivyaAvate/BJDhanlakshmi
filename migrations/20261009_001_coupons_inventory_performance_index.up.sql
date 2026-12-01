-- Migration: 20261009_001_coupons_inventory_performance_index.up.sql
-- Description: Add composite index idx_coupons_created_at ON coupons (created_at DESC, id DESC)
-- Target Database: MariaDB 11.8.9 / MySQL 8.0+ Compatible (InnoDB / utf8mb4)

SET @existCouponsCreatedIdx := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE table_schema = DATABASE()
    AND table_name = 'coupons'
    AND index_name = 'idx_coupons_created_at'
);

SET @sqlCouponsCreatedIdx := IF(
  @existCouponsCreatedIdx = 0,
  "CREATE INDEX `idx_coupons_created_at` ON `coupons` (`created_at` DESC, `id` DESC)",
  "SELECT 1"
);

PREPARE stmtCouponsCreatedIdx FROM @sqlCouponsCreatedIdx;
EXECUTE stmtCouponsCreatedIdx;
DEALLOCATE PREPARE stmtCouponsCreatedIdx;
