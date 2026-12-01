-- Phase H4.2 Migration: Shop Assignment Audits Table (UP)
CREATE TABLE IF NOT EXISTS `shop_assignment_audits` (
  `id` int NOT NULL AUTO_INCREMENT,
  `retailer_id` int NOT NULL,
  `previous_bsm_id` int DEFAULT NULL,
  `new_bsm_id` int DEFAULT NULL,
  `performed_by_type` enum('ADMIN', 'HIERARCHY') NOT NULL,
  `performed_by_id` int NOT NULL,
  `action` enum('REGISTER', 'ASSIGN', 'REASSIGN', 'UNASSIGN') NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_audit_retailer` (`retailer_id`),
  KEY `idx_audit_prev_bsm` (`previous_bsm_id`),
  KEY `idx_audit_new_bsm` (`new_bsm_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
