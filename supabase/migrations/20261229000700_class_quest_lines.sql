-- ============================================================
-- CLASS QUEST LINES: monk, fighter, noble (3 parts each)
-- NOT YET APPLIED. The owner runs this in the Supabase SQL editor.
-- Never run `supabase db push` for this file.
-- Rollback: supabase/rollback/20261229000700_class_quest_lines.down.sql
--
-- Replaces supabase/migrations/class_quests.sql (never applied, superseded).
-- Princess has no quest line. Its 2 old items are not created here.
-- Supersedes 20261229000400_noble_class_key.sql: this file writes 'noble'
-- directly, so that migration is not needed. Do not apply it.
--
-- How the app reads these rows:
--   journey.tsx    quest_line_type = 'class' and class_key = <lowercase class>,
--                  ordered by part_number.
--   questEvents    the next part is the row with the same season and
--                  part_number + 1. Season is 'class_<key>' so it never shows
--                  in the seasonal stories screen (which filters on the
--                  current season name).
--   previous_part_id is set for parts 2 and 3 to the id of the part before.
--
-- Rewards are energeia only (reward_item_id NULL). XP and coins are both paid
-- from reward_energeia.
--
-- Idempotent: each row is inserted only if no row with the same class_key and
-- part_number exists. Running it twice changes nothing.
-- ============================================================

BEGIN;

-- Step 1: columns. The baseline already defines these on fresh databases; on
-- the live table they are new. previous_part_id is read by the owner's live
-- table; this only adds it if it is missing.
ALTER TABLE seasonal_stories
  ADD COLUMN IF NOT EXISTS quest_line_type VARCHAR NOT NULL DEFAULT 'seasonal',
  ADD COLUMN IF NOT EXISTS class_key VARCHAR,
  ADD COLUMN IF NOT EXISTS previous_part_id INTEGER REFERENCES seasonal_stories (id);

-- Step 2: Monk (parts 1 to 3, in order so each part can find the one before it)
INSERT INTO seasonal_stories
  (title, intro_text, completion_text, part_number, required_items_count, required_item_name,
   quest_type, boss_difficulty, reward_energeia, reward_item_id, season, is_active,
   quest_line_type, class_key, previous_part_id)
SELECT
  'The Call to Stillness',
  'The elder beckons you to the chapel. "Before you can pray, you must first learn silence," he says. "It is harder than it sounds." Please keep a look out during your normal habits today! You may just find some quiet moments tucked among them. Bring back ten.',
  'The rope grows heavy with repetition. Something in you has begun to settle. The elder says nothing. He just nods.',
  1, 10, 'practice completed', 'collection', NULL, 50, NULL, 'class_monk', true,
  'class', 'monk', NULL
WHERE NOT EXISTS (
  SELECT 1 FROM seasonal_stories WHERE class_key = 'monk' AND part_number = 1
);

INSERT INTO seasonal_stories
  (title, intro_text, completion_text, part_number, required_items_count, required_item_name,
   quest_type, boss_difficulty, reward_energeia, reward_item_id, season, is_active,
   quest_line_type, class_key, previous_part_id)
SELECT
  'The Fasting Trial',
  'The elder sets a simple rule-book on the table. "The body pulls the mind downward. Discipline it, and the mind begins to rise." Please keep a look out during your normal habits today! You may just find a day of fasting waiting among them. Find fifteen.',
  'Your body grows lighter and your thoughts clearer. You had not noticed how much noise hunger makes until it went quiet.',
  2, 15, 'day of fasting', 'collection', NULL, 100, NULL, 'class_monk', true,
  'class', 'monk',
  (SELECT id FROM seasonal_stories WHERE class_key = 'monk' AND part_number = 1)
WHERE NOT EXISTS (
  SELECT 1 FROM seasonal_stories WHERE class_key = 'monk' AND part_number = 2
);

INSERT INTO seasonal_stories
  (title, intro_text, completion_text, part_number, required_items_count, required_item_name,
   quest_type, boss_difficulty, reward_energeia, reward_item_id, season, is_active,
   quest_line_type, class_key, previous_part_id)
SELECT
  'The Night Watch',
  'Evening bells ring through the stone corridors. "Now you must learn to pray through the dark hours," the elder says. "Something opens at night that does not open in the day." Please keep a look out during your normal habits today! A vigil may be kept among them. Keep twenty.',
  'You stand in the grey before dawn, trembling. It is not the cold. Something passed through you in the silence. The elder meets you at the chapel door and says nothing. For the first time, you understand the nod.',
  3, 20, 'vigil kept', 'collection', NULL, 200, NULL, 'class_monk', true,
  'class', 'monk',
  (SELECT id FROM seasonal_stories WHERE class_key = 'monk' AND part_number = 2)
WHERE NOT EXISTS (
  SELECT 1 FROM seasonal_stories WHERE class_key = 'monk' AND part_number = 3
);

-- Step 3: Fighter
INSERT INTO seasonal_stories
  (title, intro_text, completion_text, part_number, required_items_count, required_item_name,
   quest_type, boss_difficulty, reward_energeia, reward_item_id, season, is_active,
   quest_line_type, class_key, previous_part_id)
SELECT
  'The Oath of Arms',
  'The old knight leans on his sword in the dust of the yard. "Every great warrior I have known began here," he says. "Not in glory. In mud and repetition." Please keep a look out during your normal habits today! You may just find a training session waiting among them. Find ten.',
  'Your muscles ache. Your spirit is sharpening. The knight does not praise you. He simply says: "Again tomorrow."',
  1, 10, 'training session', 'collection', NULL, 50, NULL, 'class_fighter', true,
  'class', 'fighter', NULL
WHERE NOT EXISTS (
  SELECT 1 FROM seasonal_stories WHERE class_key = 'fighter' AND part_number = 1
);

INSERT INTO seasonal_stories
  (title, intro_text, completion_text, part_number, required_items_count, required_item_name,
   quest_type, boss_difficulty, reward_energeia, reward_item_id, season, is_active,
   quest_line_type, class_key, previous_part_id)
SELECT
  'The Fast Before Battle',
  'The knight sets down his cup. "A man who cannot go without eating cannot go without anything. Prove you can hold a fast before your next campaign." Please keep a look out during your normal habits today! A day of fasting may turn up among them. Find fifteen.',
  'You break the fast with a full chest. Something in you has been tested and held. You feel ready for more than food.',
  2, 15, 'day of fasting', 'collection', NULL, 100, NULL, 'class_fighter', true,
  'class', 'fighter',
  (SELECT id FROM seasonal_stories WHERE class_key = 'fighter' AND part_number = 1)
WHERE NOT EXISTS (
  SELECT 1 FROM seasonal_stories WHERE class_key = 'fighter' AND part_number = 2
);

INSERT INTO seasonal_stories
  (title, intro_text, completion_text, part_number, required_items_count, required_item_name,
   quest_type, boss_difficulty, reward_energeia, reward_item_id, season, is_active,
   quest_line_type, class_key, previous_part_id)
SELECT
  'The Blessed Blade',
  'The final battle has come. The old bishop meets you at the gate before dawn and draws a sign over your sword without a word. "Every trial you have faced has led here. Carry what you have learned." Please keep a look out during your normal habits today! A trial of resolve may be waiting among them. Gather twenty.',
  'The field is quiet when it ends. The sword catches the first light and seems, for a moment, to hold it. The knight was right about something: glory is not loud.',
  3, 20, 'trial of resolve', 'collection', NULL, 200, NULL, 'class_fighter', true,
  'class', 'fighter',
  (SELECT id FROM seasonal_stories WHERE class_key = 'fighter' AND part_number = 2)
WHERE NOT EXISTS (
  SELECT 1 FROM seasonal_stories WHERE class_key = 'fighter' AND part_number = 3
);

-- Step 4: Noble
INSERT INTO seasonal_stories
  (title, intro_text, completion_text, part_number, required_items_count, required_item_name,
   quest_type, boss_difficulty, reward_energeia, reward_item_id, season, is_active,
   quest_line_type, class_key, previous_part_id)
SELECT
  'The Weight of the Seal',
  'Your steward places a stack of petitions on the table. "My lord, they have been waiting." Ten judgments await your seal. Each one is someone''s life. Please keep a look out during your normal habits today! A judgment may turn up among them. Rule well.',
  'The petitioners leave. Your chamberlain looks at you differently. "Word has already reached the next province," he says.',
  1, 10, 'judgment rendered', 'collection', NULL, 50, NULL, 'class_noble', true,
  'class', 'noble', NULL
WHERE NOT EXISTS (
  SELECT 1 FROM seasonal_stories WHERE class_key = 'noble' AND part_number = 1
);

INSERT INTO seasonal_stories
  (title, intro_text, completion_text, part_number, required_items_count, required_item_name,
   quest_type, boss_difficulty, reward_energeia, reward_item_id, season, is_active,
   quest_line_type, class_key, previous_part_id)
SELECT
  'The Tithe',
  'The bishop arrives with his ledger and sets it open without preamble. "A lord who takes and does not give is not ruling. He is consuming. Render the tithe fifteen times." Please keep a look out during your normal habits today! A tithe may turn up among them.',
  'The bishop closes his ledger. Your hall feels, somehow, more open than it did before.',
  2, 15, 'tithe rendered', 'collection', NULL, 100, NULL, 'class_noble', true,
  'class', 'noble',
  (SELECT id FROM seasonal_stories WHERE class_key = 'noble' AND part_number = 1)
WHERE NOT EXISTS (
  SELECT 1 FROM seasonal_stories WHERE class_key = 'noble' AND part_number = 2
);

INSERT INTO seasonal_stories
  (title, intro_text, completion_text, part_number, required_items_count, required_item_name,
   quest_type, boss_difficulty, reward_energeia, reward_item_id, season, is_active,
   quest_line_type, class_key, previous_part_id)
SELECT
  'The Labarum',
  'A foreign prince has crossed the border. You are asked to lead the defense, not as a soldier but as a sovereign. You carry the old standard into the field, and your men watch to see if you believe in what you are holding. Please keep a look out during your normal habits today! An act of justice may turn up among them. Gather twenty.',
  'Peace returns. You bring the standard back to the hall and hang it without ceremony. The Labarum of Constantine was not won today. It was only recognized. You have always been carrying it.',
  3, 20, 'act of justice', 'collection', NULL, 200, NULL, 'class_noble', true,
  'class', 'noble',
  (SELECT id FROM seasonal_stories WHERE class_key = 'noble' AND part_number = 2)
WHERE NOT EXISTS (
  SELECT 1 FROM seasonal_stories WHERE class_key = 'noble' AND part_number = 3
);

COMMIT;
