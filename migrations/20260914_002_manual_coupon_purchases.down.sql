-- Migration: 20260914_002_manual_coupon_purchases.down.sql
-- Description: Revert manual coupon purchase columns from coupon_purchases.

ALTER TABLE `coupon_purchases`
  DROP INDEX IF EXISTS `idx_payment_method`,
  DROP COLUMN IF EXISTS `qr_code_snapshot`,
  DROP COLUMN IF EXISTS `beneficiary_name_snapshot`,
  DROP COLUMN IF EXISTS `upi_id_snapshot`,
  DROP COLUMN IF EXISTS `ifsc_code_snapshot`,
  DROP COLUMN IF EXISTS `account_number_snapshot`,
  DROP COLUMN IF EXISTS `bank_name_snapshot`,
  DROP COLUMN IF EXISTS `payment_settings_id`,
  DROP COLUMN IF EXISTS `reviewed_at`,
  DROP COLUMN IF EXISTS `reviewed_by`,
  DROP COLUMN IF EXISTS `rejection_reason`,
  DROP COLUMN IF EXISTS `payment_proof`,
  DROP COLUMN IF EXISTS `transaction_id`,
  DROP COLUMN IF EXISTS `payment_method`,
  MODIFY COLUMN `payment_status` ENUM('PENDING', 'SUCCESS', 'FAILED') NOT NULL DEFAULT 'PENDING';
