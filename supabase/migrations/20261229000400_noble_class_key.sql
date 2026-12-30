-- ============================================================
-- NOBLE CLASS KEY: nobleman -> noble
-- NOT YET APPLIED. The owner runs this in the SQL editor after checking:
--   select class_key, count(*) from seasonal_stories
--   where quest_line_type = 'class' group by 1;
-- Rollback: supabase/rollback/20261229000400_noble_class_key.down.sql
--
-- Onboarding stores the class as "Noble" and the app now looks quest lines up
-- by the lowercase key, so the Noble quest line and the Labarum must use "noble"
-- (as character_sets.sql already does), and items_master rows keyed "nobleman"
-- move too. Idempotent: running it twice changes nothing.
-- ============================================================

BEGIN;

UPDATE seasonal_stories
   SET class_key = 'noble'
 WHERE class_key = 'nobleman'
   AND quest_line_type = 'class';

-- Every item keyed to the old name: the Labarum, and the 14 Noble items in
-- seasonal_items.sql (canWear compares against the lowercase player class).
UPDATE items_master
   SET required_class = 'noble'
 WHERE required_class = 'nobleman';

COMMIT;
