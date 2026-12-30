-- ============================================================
-- HOLD OFF QUEST REWARD ITEMS (placeholder art)
-- APPLIED to the live database on 2026-12-29 (by hand in the SQL editor).
--
-- Finishing the last part of a season's story line grants the player's class
-- the matching items_master row with is_quest_reward = true
-- (utils/questEvents.ts grantClassReward). All 16 such rows still had
-- placeholder art, so for v1 quests pay XP and coins only.
-- Idempotent: a second run finds no flagged placeholder rows.
--
-- To turn the rewards back on once real art exists, run for each item:
--   UPDATE items_master SET is_quest_reward = true WHERE name = '<name>';
-- The 16 items: Aegis of the Incarnation; Bulwark of the Cross; Crown of Harvest
-- Gold; Crown of Tabor; Derzhava of the Theophany; Shield of the Steward; Stole
-- of the Great Fast; Stole of the Life-Giver; Stole of Uncreated Light; The
-- Diadem of Humility; The Martyr's Stole; The Paschal Bulava; The Staff of Tabor
-- Light; The Verdant Shield; The Vine Scepter of the Dormition; The Wreath of
-- Thorns. Note: rows with required_class 'nobleman' never matched a 'Noble'
-- player; fix the key (see 20261229000400_noble_class_key.sql) when re-enabling.
-- ============================================================

UPDATE items_master
SET is_quest_reward = false
WHERE is_quest_reward = true
  AND image_path ILIKE '%placeholder%';
