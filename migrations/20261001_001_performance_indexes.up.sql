-- ====================================================================
-- Migration: 20261001_001_performance_indexes.up.sql
-- Description: Add database performance indexes for large dataset scale
-- Safe & Reversible
-- ====================================================================

-- 1. Accelerate coupon verification, barcode/QR lookup, and public download
CREATE INDEX idx_coupons_serial_no ON coupons(serial_no);

-- 2. Accelerate customer lookup, search, and validation by mobile number
CREATE INDEX idx_customers_mobile ON customers(mobile);

-- 3. Accelerate customer search by name
CREATE INDEX idx_customers_name ON customers(name);

-- 4. Accelerate retailer lookup, search, and login validation by contact number
CREATE INDEX idx_retailers_contact_no ON retailers(contact_no);

-- 5. Accelerate customer coupon assignment history sorting and date filtering
CREATE INDEX idx_customer_coupons_assigned_at ON customer_coupons(assigned_at);

-- 6. Accelerate invoice listing and date-range reporting
CREATE INDEX idx_invoices_date ON invoices(date);
