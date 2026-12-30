-- Undoes 20261229000700_class_quest_lines.sql: removes the nine class quest rows.
-- The columns (quest_line_type, class_key, previous_part_id) are kept.
-- Deletes the progress rows first: user_story_progress.story_id references
-- seasonal_stories(id) with no ON DELETE action, so the delete would fail
-- otherwise. Players who started a class line lose that progress.

BEGIN;

DELETE FROM user_story_progress
 WHERE story_id IN (
   SELECT id FROM seasonal_stories WHERE quest_line_type = 'class'
 );

-- Clear the chain first so the rows can be deleted in one statement.
UPDATE seasonal_stories
   SET previous_part_id = NULL
 WHERE quest_line_type = 'class';

DELETE FROM seasonal_stories
 WHERE quest_line_type = 'class';

COMMIT;
