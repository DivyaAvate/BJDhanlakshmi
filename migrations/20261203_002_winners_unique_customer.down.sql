-- Rollback: 20261203_002_winners_unique_customer
-- Removes the database-level one-win-per-customer guarantee (application checks remain).
SET @hasUqWinnersCustomer := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'winners' AND INDEX_NAME = 'uq_winners_customer'
);
SET @sqlDropUqWinnersCustomer := IF(
  @hasUqWinnersCustomer = 1,
  'ALTER TABLE `winners` DROP INDEX `uq_winners_customer`',
  'SELECT 1'
);
PREPARE stmtDropUqWinnersCustomer FROM @sqlDropUqWinnersCustomer;
EXECUTE stmtDropUqWinnersCustomer;
DEALLOCATE PREPARE stmtDropUqWinnersCustomer;
