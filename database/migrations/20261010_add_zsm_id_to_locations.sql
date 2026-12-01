-- Migration: Add zsm_id column and index to locations table for Diamond (ZSM) territory filtering
-- Dhanlakshmi Mahaevents
-- Date: 2026-10-10

SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() 
    AND TABLE_NAME = 'locations' 
    AND COLUMN_NAME = 'zsm_id'
);

SET @sql_add_column = IF(@col_exists = 0,
  'ALTER TABLE locations ADD COLUMN zsm_id INT NULL DEFAULT NULL AFTER display_order',
  'SELECT "Column zsm_id already exists on locations"'
);

PREPARE stmt_col FROM @sql_add_column;
EXECUTE stmt_col;
DEALLOCATE PREPARE stmt_col;

-- Add index on zsm_id if not present
SET @idx_exists = (
  SELECT COUNT(*) FROM information_schema.STATISTICS 
  WHERE TABLE_SCHEMA = DATABASE() 
    AND TABLE_NAME = 'locations' 
    AND INDEX_NAME = 'idx_locations_zsm'
);

SET @sql_add_idx = IF(@idx_exists = 0,
  'ALTER TABLE locations ADD KEY idx_locations_zsm (zsm_id)',
  'SELECT "Index idx_locations_zsm already exists on locations"'
);

PREPARE stmt_idx FROM @sql_add_idx;
EXECUTE stmt_idx;
DEALLOCATE PREPARE stmt_idx;
