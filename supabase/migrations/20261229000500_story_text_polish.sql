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
UPDATE seasonal_stories
SET intro_text = regexp_replace(
  intro_text,
  'The Lesson:.*$',
  'Fasting is gymnastics for the soul: it trains the will to say "no" to small things, so that it can say "no" to the great temptations later. Keep a lookout as you tend your habits, and the forest will give up its herbs.',
  's'
)
WHERE id = 2 AND intro_text LIKE '%The Lesson:%';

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
