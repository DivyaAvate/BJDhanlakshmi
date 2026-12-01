-- ====================================================================
-- Migration: 20261001_001_performance_indexes.down.sql
-- Description: Revert performance indexes created in 20261001_001_performance_indexes.up.sql
-- Safe & Reversible
-- ====================================================================

ALTER TABLE `coupons` DROP INDEX `idx_coupons_serial_no`;
ALTER TABLE `customers` DROP INDEX `idx_customers_mobile`;
ALTER TABLE `customers` DROP INDEX `idx_customers_name`;
ALTER TABLE `retailers` DROP INDEX `idx_retailers_contact_no`;
ALTER TABLE `customer_coupons` DROP INDEX `idx_customer_coupons_assigned_at`;
ALTER TABLE `invoices` DROP INDEX `idx_invoices_date`;
