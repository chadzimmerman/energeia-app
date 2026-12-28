-- Read-only. Run each query before 20261227000200_server_side_rules.sql.

-- 1. Must return no rows: step 1 makes invite codes unique.
SELECT invite_code, count(*) FROM public.groups GROUP BY invite_code HAVING count(*) > 1;

-- 2. What the functions do today. Step 1 replaces delete_user, get_my_group_id and
--    increment_group_progress (it keeps a copy). Check that delete_user does nothing
--    the new version leaves out.
SELECT p.proname, pg_get_functiondef(p.oid) FROM pg_proc p
WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f';

-- 3. Older text that breaks the new rules. Nothing here stops the migration:
--    group names are cleaned by step 1 (the rollback restores them), feedback is
--    left as it is, and the rest keeps working until the player changes it.
SELECT 'groups.name' AS field, 'length' AS problem, count(*) FROM public.groups WHERE char_length(name) NOT BETWEEN 1 AND 40
UNION ALL SELECT 'groups.name', 'characters', count(*) FROM public.groups WHERE name ~ '[\u0001-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]'
UNION ALL SELECT 'feedback.message', 'length', count(*) FROM public.feedback WHERE char_length(message) NOT BETWEEN 1 AND 4000
UNION ALL SELECT 'profiles.username', 'length', count(*) FROM public.profiles WHERE char_length(username) > 30
UNION ALL SELECT 'profiles.username', 'characters', count(*) FROM public.profiles WHERE username ~ ('^\s*$|' || '[\u0001-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]')
UNION ALL SELECT 'profiles.handle', 'length', count(*) FROM public.profiles WHERE char_length(handle) > 60
UNION ALL SELECT 'profiles.handle', 'characters', count(*) FROM public.profiles WHERE handle ~ ('^\s*$|' || '[\u0001-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]')
UNION ALL SELECT 'user_habits.title', 'length', count(*) FROM public.user_habits WHERE char_length(title) > 100
UNION ALL SELECT 'user_habits.notes', 'length', count(*) FROM public.user_habits WHERE char_length(notes) > 2000
UNION ALL SELECT 'habit_logs.notes', 'length', count(*) FROM public.habit_logs WHERE char_length(notes) > 2000
UNION ALL SELECT 'user_inventory.pet_name', 'length', count(*) FROM public.user_inventory WHERE char_length(pet_name) > 24;

-- 4. The largest amounts the game hands out. Step 1 allows a gain of 1,000 currency
--    per update, so sale_price and quest_reward must be under that.
SELECT (SELECT max(base_energeia_cost) / 2 FROM public.items_master) AS sale_price,
       (SELECT max(hidden_buff_value) FROM public.items_master) AS item_bonus,
       (SELECT max(reward_energeia) FROM public.seasonal_stories) AS quest_reward;

-- 5. The random code generator. Must return "extensions".
SELECT n.nspname FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
WHERE e.extname = 'pgcrypto';

-- 6. The real column types, and the defaults for a new profile. Any number type is
--    fine for the stats. Health must default to 100 or less, level to 1, the rest to 0.
SELECT column_name, data_type, column_default FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'profiles';

-- 7. Types the functions rely on. Expected: groups.id, groups.created_by,
--    profiles.group_id and user_inventory.id uuid; the quest ids integer.
SELECT table_name, column_name, data_type FROM information_schema.columns
WHERE table_schema = 'public' AND (table_name, column_name) IN (
  ('groups', 'id'), ('groups', 'created_by'), ('groups', 'name'), ('profiles', 'group_id'),
  ('group_story_progress', 'group_id'), ('group_story_progress', 'quest_id'),
  ('group_quests', 'id'), ('user_inventory', 'id'), ('user_inventory', 'quantity'));

-- 8. Players at or over a cap. Should return no rows. For anyone listed, the game
--    refuses every further gain, and a habit press then fails after its streak is
--    saved. Lower the value to leave some room before step 1, for example:
--      UPDATE public.profiles SET energeia_currency = 900000 WHERE energeia_currency >= 1000000;
--    or raise the cap in guard_profile_write, in step 1.
SELECT id, level, energeia_currency, current_energeia, current_health, max_health, base_max_health
FROM public.profiles
WHERE level >= 1000 OR energeia_currency >= 1000000 OR current_energeia >= 25000
   OR greatest(current_health, max_health, base_max_health) >= 100000;
