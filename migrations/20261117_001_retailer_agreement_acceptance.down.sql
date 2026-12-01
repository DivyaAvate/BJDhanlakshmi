-- Migration: 20261117_001_retailer_agreement_acceptance.down.sql
-- Description: Rollback agreement acceptance audit columns from retailers table

SET @existAcceptedAt := (
  SELECT COUNT(*) 
  FROM information_schema.COLUMNS 
  WHERE table_schema = DATABASE() 
    AND table_name = 'retailers' 
    AND column_name = 'agreement_accepted_at'
);

SET @sqlAcceptedAt := IF(
  @existAcceptedAt > 0, 
  'ALTER TABLE `retailers` DROP COLUMN `agreement_accepted_at`', 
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
  @existAgrVersion > 0, 
  'ALTER TABLE `retailers` DROP COLUMN `agreement_version`', 
  'SELECT 1'
);

PREPARE stmtAgrVersion FROM @sqlAgrVersion;
EXECUTE stmtAgrVersion;
DEALLOCATE PREPARE stmtAgrVersion;

