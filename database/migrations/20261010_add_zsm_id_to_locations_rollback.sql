-- Rollback Migration: Remove zsm_id column and index from locations table
-- Dhanlakshmi Mahaevents
-- Date: 2026-10-10

SET @idx_exists = (
  SELECT COUNT(*) FROM information_schema.STATISTICS 
  WHERE TABLE_SCHEMA = DATABASE() 
    AND TABLE_NAME = 'locations' 
    AND INDEX_NAME = 'idx_locations_zsm'
);

SET @sql_drop_idx = IF(@idx_exists > 0,
  'ALTER TABLE locations DROP KEY idx_locations_zsm',
  'SELECT "Index idx_locations_zsm does not exist"'
);

PREPARE stmt_drop_idx FROM @sql_drop_idx;
EXECUTE stmt_drop_idx;
DEALLOCATE PREPARE stmt_drop_idx;

SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() 
    AND TABLE_NAME = 'locations' 
    AND COLUMN_NAME = 'zsm_id'
);

SET @sql_drop_col = IF(@col_exists > 0,
  'ALTER TABLE locations DROP COLUMN zsm_id',
  'SELECT "Column zsm_id does not exist on locations"'
);

PREPARE stmt_drop_col FROM @sql_drop_col;
EXECUTE stmt_drop_col;
DEALLOCATE PREPARE stmt_drop_col;
