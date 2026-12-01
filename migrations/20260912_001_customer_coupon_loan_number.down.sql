-- Migration: 20260912_001_customer_coupon_loan_number.down.sql
-- Description: Remove loan_number column from customer_coupons table.
-- Environment: MariaDB 11.8.x / MySQL 8.0 Compatible Additive Migration

ALTER TABLE `customer_coupons`
DROP COLUMN `loan_number`;
