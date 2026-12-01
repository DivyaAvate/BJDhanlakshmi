-- ============================================================================
-- Migration: 20261016_002_add_updated_by_to_system_settings.down.sql
-- Description: Reverts updated_by column addition from system_settings table
-- ============================================================================

ALTER TABLE `system_settings`
  DROP COLUMN IF EXISTS `updated_by`;
