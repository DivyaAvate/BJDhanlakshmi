-- Migration: 20261029_001_phone_change_audits.down.sql
-- Description: Rollback audit log table for phone number modifications

DROP TABLE IF EXISTS phone_change_audits;
