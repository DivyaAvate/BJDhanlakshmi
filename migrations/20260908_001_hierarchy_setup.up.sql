-- ============================================================
-- DHANLAKSHMI MAHAEVENTS — PHASE H2
-- MIGRATION: 20260908_001_hierarchy_setup.up.sql
-- DESCRIPTION: Create hierarchy_users table and add retailers.bsm_id
-- ============================================================

-- 1. Create hierarchy_users table
CREATE TABLE IF NOT EXISTS `hierarchy_users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `role` enum('ZSM','RSM','ASM','BSM') NOT NULL,
  `parent_id` int DEFAULT NULL,
  `name` varchar(255) NOT NULL,
  `email` varchar(255) DEFAULT NULL,
  `phone` varchar(20) NOT NULL,
  `address` text DEFAULT NULL,
  `pin_code` varchar(10) DEFAULT NULL,
  `password_hash` varchar(255) NOT NULL,
  `status` enum('Active','Inactive','Suspended') DEFAULT 'Active',
  `path` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `phone` (`phone`),
  KEY `idx_parent` (`parent_id`),
  KEY `idx_role` (`role`),
  KEY `idx_path` (`path`),
  CONSTRAINT `fk_hierarchy_parent` FOREIGN KEY (`parent_id`) REFERENCES `hierarchy_users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2. Alter retailers to add bsm_id (if not already present)
-- Note: Handled by runner with existence check for cross-version safety
