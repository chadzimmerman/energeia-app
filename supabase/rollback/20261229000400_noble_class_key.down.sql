-- Undoes 20261229000400_noble_class_key.sql: puts the quest line key back to "nobleman".
-- Only run this if the app build that reads "noble" has been rolled back too,
-- otherwise the Noble quest line and the Labarum disappear for Noble players.

BEGIN;

UPDATE seasonal_stories
   SET class_key = 'nobleman'
 WHERE class_key = 'noble'
   AND quest_line_type = 'class';

-- items_master is not reverted here: character_sets.sql items also use 'noble',
-- so a blanket revert would move them too. The seasonal Noble items and the
-- Labarum stay 'noble'. Restore them by name if the old key is needed.

COMMIT;
