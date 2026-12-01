-- ============================================================================
-- Migration: 20261016_002_add_updated_by_to_system_settings.up.sql
-- Description: Adds updated_by INT NULL audit column to system_settings table
-- ============================================================================

ALTER TABLE `system_settings`
  ADD COLUMN IF NOT EXISTS `updated_by` INT NULL AFTER `description`;
