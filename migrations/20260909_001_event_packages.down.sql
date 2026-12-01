-- Migration: 20260909_001_event_packages.down.sql
-- Description: Drop event_packages table and foreign keys

-- Drop foreign keys if exist
ALTER TABLE `retailers` DROP FOREIGN KEY `fk_retailer_package`;
ALTER TABLE `invoices` DROP FOREIGN KEY `fk_invoice_package`;

-- Drop columns if exist
ALTER TABLE `retailers` DROP COLUMN `package_id`;
ALTER TABLE `invoices` DROP COLUMN `package_id`;

-- Drop table
DROP TABLE IF EXISTS `event_packages`;
