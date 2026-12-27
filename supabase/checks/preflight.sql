-- Read-only. Run each query before 20261227000200_server_side_rules.sql.

-- 1. Must return no rows: step 1 makes invite codes unique.
SELECT invite_code, count(*) FROM public.groups GROUP BY invite_code HAVING count(*) > 1;

-- 2. What the functions do today. Step 1 replaces delete_user, get_my_group_id and
--    increment_group_progress (it keeps a copy). Check that delete_user does nothing
--    the new version leaves out.
SELECT p.proname, pg_get_functiondef(p.oid) FROM pg_proc p
WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f';

-- 3. Older text past the new limits. It keeps working, but any group or feedback
--    row here means that constraint applies to new rows only. Shorten any group
--    name listed, or its creator's account cannot be deleted while others are in it.
SELECT 'groups.name' AS field, count(*) FROM public.groups WHERE char_length(name) NOT BETWEEN 1 AND 40
UNION ALL SELECT 'feedback.message', count(*) FROM public.feedback WHERE char_length(message) NOT BETWEEN 1 AND 4000
UNION ALL SELECT 'profiles.username', count(*) FROM public.profiles WHERE char_length(username) > 30
UNION ALL SELECT 'user_habits.title', count(*) FROM public.user_habits WHERE char_length(title) > 100
UNION ALL SELECT 'user_habits.notes', count(*) FROM public.user_habits WHERE char_length(notes) > 2000
UNION ALL SELECT 'habit_logs.notes', count(*) FROM public.habit_logs WHERE char_length(notes) > 2000
UNION ALL SELECT 'user_inventory.pet_name', count(*) FROM public.user_inventory WHERE char_length(pet_name) > 24;

-- 4. The largest amounts the game hands out. Step 1 allows a gain of 1,000 currency
--    per update, so sale_price and quest_reward must be under that.
SELECT (SELECT max(base_energeia_cost) / 2 FROM public.items_master) AS sale_price,
       (SELECT max(hidden_buff_value) FROM public.items_master) AS item_bonus,
       (SELECT max(reward_energeia) FROM public.seasonal_stories) AS quest_reward;

-- 5. The random code generator. Must return "extensions".
SELECT n.nspname FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
WHERE e.extname = 'pgcrypto';

-- 6. Defaults for a new profile. Health must be 100 or less, level 1, the rest 0.
SELECT column_name, data_type, column_default FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'profiles';
