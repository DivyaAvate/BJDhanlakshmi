-- Revert targeted resolution for locations 14 and 85
UPDATE locations
SET zsm_id = NULL
WHERE id IN (14, 85);
