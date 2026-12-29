-- ============================================================
-- STORY TEXT POLISH: replace developer notes with in-story hints
-- APPLIED to the live database on 2026-12-29 (by hand in the SQL editor).
--
-- Three seasonal story rows (ids 1, 2, 3) still carry design notes that
-- players can read ("(Mechanic: ...)", "The Lesson: ...", "the player must
-- ..."). They become hints written inside the story. Only those passages
-- change; every other word stays. Idempotent: once the notes are gone the
-- patterns match nothing, so a second run changes nothing.
-- ============================================================

BEGIN;

-- 1. The Holy Fool and the River
UPDATE seasonal_stories
SET intro_text = regexp_replace(
  intro_text,
  '\(Mechanic:.*$',
  'Keep a lookout as you tend your habits today. You may just find some.',
  's'
)
WHERE id = 1 AND intro_text LIKE '%(Mechanic:%';

-- 2. The Gathering (Strengthening the Will)
-- The notes for part 2 live in completion_text, and the whole column is design
-- notes, so it becomes a short ending in the story's voice.
UPDATE seasonal_stories
SET completion_text = 'You return with the herbs and roots. The young ascetic takes them without a word of thanks, but his hands tremble as he sorts the bitter from the sweet. "Fasting," you tell him gently, "is gymnastics for the soul. It trains the will to say no to small things, so that it can say no to the great temptations later." He grunts, unconvinced, but for once he does not boast.'
WHERE id = 2 AND position('The Lesson:' in completion_text) > 0;

-- 3. The Confrontation of Arrogance
UPDATE seasonal_stories
SET intro_text = regexp_replace(
  intro_text,
  'Mechanic:.*$',
  'You cannot strike it down with a blade. Each Act of Grace, a small good deed done as you tend your habits, weakens the shadow.',
  's'
)
WHERE id = 3 AND intro_text LIKE '%Mechanic:%';

UPDATE seasonal_stories
SET completion_text = regexp_replace(
  completion_text,
  '^To defeat the shadow[^\n]*\n+',
  E'You kneel and ask forgiveness on the ascetic''s behalf.\n\n'
)
WHERE id = 3 AND completion_text LIKE 'To defeat the shadow, the player%';

COMMIT;
