-- Migration: 20260912_001_customer_coupon_loan_number.up.sql
-- Description: Add nullable loan_number column to customer_coupons table for transaction-level loan tracking.
-- Environment: MariaDB 11.8.x / MySQL 8.0 Compatible Additive Migration

ALTER TABLE `customer_coupons`
ADD COLUMN `loan_number` VARCHAR(100) NULL DEFAULT NULL AFTER `amount`;
