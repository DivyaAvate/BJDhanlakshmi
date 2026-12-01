-- Migration: 20261117_001_retailer_agreement_acceptance.up.sql
-- Description: Add agreement acceptance audit columns to retailers table (idempotent)

SET @existAcceptedAt := (
  SELECT COUNT(*) 
  FROM information_schema.COLUMNS 
  WHERE table_schema = DATABASE() 
    AND table_name = 'retailers' 
    AND column_name = 'agreement_accepted_at'
);

SET @sqlAcceptedAt := IF(
  @existAcceptedAt = 0, 
  'ALTER TABLE `retailers` ADD COLUMN `agreement_accepted_at` TIMESTAMP NULL DEFAULT NULL AFTER `payment_status`', 
  'SELECT 1'
);

PREPARE stmtAcceptedAt FROM @sqlAcceptedAt;
EXECUTE stmtAcceptedAt;
DEALLOCATE PREPARE stmtAcceptedAt;

SET @existAgrVersion := (
  SELECT COUNT(*) 
  FROM information_schema.COLUMNS 
  WHERE table_schema = DATABASE() 
    AND table_name = 'retailers' 
    AND column_name = 'agreement_version'
);

SET @sqlAgrVersion := IF(
  @existAgrVersion = 0, 
  'ALTER TABLE `retailers` ADD COLUMN `agreement_version` VARCHAR(50) NULL DEFAULT NULL AFTER `agreement_accepted_at`', 
  'SELECT 1'
);

PREPARE stmtAgrVersion FROM @sqlAgrVersion;
EXECUTE stmtAgrVersion;
DEALLOCATE PREPARE stmtAgrVersion;

