-- =========================================================================
-- Performance Indexes & Data Normalization for Hierarchy Coupon Pages
-- Date: 2026-10-30
-- Optimizes:
-- 1. customer_coupons data normalization (retailer_id, location_id backfill)
-- 2. coupons (location_id, status) - Instant territory inventory aggregation
-- 3. coupons (retailer_id, status) - Instant retailer inventory aggregation
-- 4. customer_coupons (location_id, assigned_at) - Instant territory date filtering
-- 5. customer_coupons (retailer_id, assigned_at) - Instant retailer date filtering
-- =========================================================================

-- Backfill any missing retailer_id / location_id on customer_coupons from coupons
UPDATE customer_coupons cc
JOIN coupons c ON cc.coupon_id = c.id
SET cc.retailer_id = c.retailer_id, cc.location_id = c.location_id
WHERE cc.retailer_id IS NULL OR cc.location_id IS NULL;

-- coupons: Composite index for territory inventory aggregation
SET @exist := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'coupons' AND index_name = 'idx_coupons_loc_status');
SET @sqlstmt := IF(@exist = 0, 'ALTER TABLE coupons ADD INDEX idx_coupons_loc_status (location_id, status)', 'SELECT "idx_coupons_loc_status already exists"');
PREPARE stmt FROM @sqlstmt;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- coupons: Composite index for retailer inventory aggregation
SET @exist := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'coupons' AND index_name = 'idx_coupons_ret_status');
SET @sqlstmt := IF(@exist = 0, 'ALTER TABLE coupons ADD INDEX idx_coupons_ret_status (retailer_id, status)', 'SELECT "idx_coupons_ret_status already exists"');
PREPARE stmt FROM @sqlstmt;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- customer_coupons: Composite index for territory date filtering
SET @exist := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'customer_coupons' AND index_name = 'idx_cc_loc_assigned');
SET @sqlstmt := IF(@exist = 0, 'ALTER TABLE customer_coupons ADD INDEX idx_cc_loc_assigned (location_id, assigned_at)', 'SELECT "idx_cc_loc_assigned already exists"');
PREPARE stmt FROM @sqlstmt;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- customer_coupons: Composite index for retailer date filtering
SET @exist := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'customer_coupons' AND index_name = 'idx_cc_ret_assigned');
SET @sqlstmt := IF(@exist = 0, 'ALTER TABLE customer_coupons ADD INDEX idx_cc_ret_assigned (retailer_id, assigned_at)', 'SELECT "idx_cc_ret_assigned already exists"');
PREPARE stmt FROM @sqlstmt;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
