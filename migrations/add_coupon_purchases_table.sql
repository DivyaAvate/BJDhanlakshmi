-- Migration: Add coupon_purchases table
-- Purpose: Records single coupon purchases by active retailers with pricing snapshot, Razorpay tracking, and invoice link.
-- Additive only: Does NOT drop, alter, or modify existing tables.

CREATE TABLE IF NOT EXISTS coupon_purchases (
  id INT AUTO_INCREMENT PRIMARY KEY,
  purchase_ref VARCHAR(50) NOT NULL UNIQUE,
  retailer_id INT NOT NULL,
  package_id INT NOT NULL,
  quantity INT NOT NULL,
  single_coupon_price DECIMAL(10,2) NOT NULL,
  subtotal DECIMAL(12,2) NOT NULL,
  gst_applicable TINYINT(1) DEFAULT 1,
  gst_rate DECIMAL(5,2) DEFAULT 18.00,
  gst_amount DECIMAL(12,2) NOT NULL,
  total_amount DECIMAL(12,2) NOT NULL,
  razorpay_order_id VARCHAR(100) UNIQUE,
  razorpay_payment_id VARCHAR(100),
  razorpay_signature VARCHAR(255),
  payment_status ENUM('PENDING', 'SUCCESS', 'FAILED') DEFAULT 'PENDING',
  invoice_id INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL,
  INDEX idx_retailer_id (retailer_id),
  INDEX idx_razorpay_order_id (razorpay_order_id),
  INDEX idx_payment_status (payment_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
