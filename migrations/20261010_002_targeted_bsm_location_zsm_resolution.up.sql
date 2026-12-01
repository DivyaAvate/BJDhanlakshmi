-- Targeted resolution: Update locations 14 and 85 with their authoritative Diamond (ZSM) ID
-- dynamically derived from their assigned active BSM's hierarchy lineage.
-- Safe and non-destructive: Only updates locations 14 and 85 where zsm_id is NULL
-- and where assigned BSMs unambiguously belong to a single Diamond.
UPDATE locations l
JOIN (
  SELECT 
    bl.location_id, 
    MIN(CAST(SUBSTRING_INDEX(SUBSTRING(bsm.path, 2), '/', 1) AS UNSIGNED)) as authoritative_zsm_id
  FROM bsm_locations bl
  JOIN hierarchy_users bsm ON bl.bsm_id = bsm.id
  WHERE bsm.role = 'BSM' 
    AND bsm.status = 'Active'
    AND bl.location_id IN (14, 85)
  GROUP BY bl.location_id
  HAVING COUNT(DISTINCT SUBSTRING_INDEX(SUBSTRING(bsm.path, 2), '/', 1)) = 1
) targeted ON l.id = targeted.location_id
SET l.zsm_id = targeted.authoritative_zsm_id
WHERE l.zsm_id IS NULL;
