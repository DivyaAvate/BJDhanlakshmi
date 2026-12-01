-- Migration: 20261029_001_phone_change_audits.up.sql
-- Description: Audit log table for authorized administrator phone number modifications
-- Author: B.J. Dhanlakshmi Security Team

CREATE TABLE IF NOT EXISTS phone_change_audits (
  id INT AUTO_INCREMENT PRIMARY KEY,
  target_type ENUM('RETAILER', 'HIERARCHY_USER', 'ADMIN') NOT NULL,
  target_id INT NOT NULL,
  target_name VARCHAR(255) NULL,
  previous_phone VARCHAR(20) NOT NULL,
  new_phone VARCHAR(20) NOT NULL,
  changed_by_type ENUM('ADMIN') NOT NULL DEFAULT 'ADMIN',
  changed_by_id INT NOT NULL,
  changed_by_name VARCHAR(255) NULL,
  reason VARCHAR(500) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_target (target_type, target_id),
  INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
