-- Rollback: 20261203_001_winner_notifications_pending
-- WARNING: drops the queue of BLOCKED winner messages. Export it first if any rows exist:
--   SELECT * FROM winner_notifications_pending;
DROP TABLE IF EXISTS `winner_notifications_pending`;
