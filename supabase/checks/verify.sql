-- Read-only. Every row should say ok. Run it after each step, not before step 1.
-- After step 1 only, the rows marked (step 2) say NOT YET.

WITH checks (name, passed, step) AS (
  VALUES
  ('row level security is on for every table', NOT EXISTS (
    SELECT 1 FROM pg_class WHERE relnamespace = 'public'::regnamespace
      AND relkind = 'r' AND NOT relrowsecurity), 1),
  ('signed-out clients have no table access', NOT EXISTS (
    SELECT 1 FROM information_schema.role_table_grants
    WHERE table_schema = 'public' AND grantee = 'anon' AND table_name <> 'app_config'), 1),
  ('no policy applies to everyone', NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename <> 'app_config'
      AND roles && ARRAY['public', 'anon']::name[]), 1),
  ('signed-out clients can call no function', NOT EXISTS (
    SELECT 1 FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
      AND p.prokind = 'f' AND has_function_privilege('anon', p.oid, 'EXECUTE')
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')), 1),
  ('every SECURITY DEFINER function pins search_path', NOT EXISTS (
    SELECT 1 FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef
      AND NOT EXISTS (SELECT 1 FROM unnest(coalesce(p.proconfig, '{}')) c
                      WHERE c LIKE 'search_path=%')), 1),
  ('clients cannot write subscription or account columns', NOT EXISTS (
    SELECT 1 FROM information_schema.column_privileges
    WHERE table_schema = 'public' AND table_name = 'profiles' AND grantee = 'authenticated'
      AND privilege_type IN ('INSERT', 'UPDATE')
      AND column_name IN ('is_subscriber', 'subscription_started_at', 'subscription_expires_at',
                          'created_at', 'max_energeia')), 1),
  ('the catalogue is read only', NOT EXISTS (
    SELECT 1 FROM information_schema.role_table_grants
    WHERE table_schema = 'public' AND grantee = 'authenticated' AND privilege_type <> 'SELECT'
      AND table_name IN ('bosses', 'group_quests', 'items_master', 'seasonal_stories')), 1),
  ('the write triggers are in place', (
    SELECT count(*) = 5 FROM pg_trigger WHERE tgenabled = 'O' AND tgname IN (
      'profiles_guard_write', 'profiles_guard_text', 'user_habits_guard_text',
      'habit_logs_guard_text', 'user_inventory_guard_text')), 1),
  ('invite codes are unique', to_regclass('public.groups_invite_code_key') IS NOT NULL, 1),
  ('text constraints cover older rows too', (
    SELECT count(*) = 2 FROM pg_constraint WHERE convalidated
      AND conname IN ('groups_name_format', 'feedback_message_length')), 1),
  ('functions made later are not open to clients', NOT EXISTS (
    SELECT 1 FROM pg_default_acl d, aclexplode(d.defaclacl) a
    WHERE d.defaclrole = current_user::regrole AND d.defaclobjtype = 'f'
      AND d.defaclnamespace IN (0, 'public'::regnamespace) AND a.privilege_type = 'EXECUTE' AND a.grantee IN (0, 'anon'::regrole, 'authenticated'::regrole)) AND EXISTS (
    SELECT 1 FROM pg_default_acl d
    WHERE d.defaclrole = current_user::regrole AND d.defaclobjtype = 'f' AND d.defaclnamespace = 0), 1),
  ('clients cannot choose an invite code', NOT has_column_privilege(
    'authenticated', 'public.groups', 'invite_code', 'INSERT'), 1),
  ('clients cannot call increment_group_progress', NOT has_function_privilege(
    'authenticated', 'public.increment_group_progress(uuid, integer, integer)', 'EXECUTE'), 1),
  ('every invite code that all players could read is replaced', NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'groups'
      AND policyname = 'Players read groups') AND NOT EXISTS (
    SELECT 1 FROM public.groups WHERE invite_code IS NULL OR length(invite_code) < 12
      OR sha256(convert_to(invite_code, 'UTF8')) IN (
        SELECT code_hash FROM app_private.replaced_invite_codes)), 2),
  ('clients cannot write group_id', NOT has_column_privilege(
    'authenticated', 'public.profiles', 'group_id', 'UPDATE'), 2),
  ('groups and their progress change only through functions', NOT EXISTS (
    SELECT 1 FROM information_schema.role_table_grants
    WHERE table_schema = 'public' AND grantee = 'authenticated' AND privilege_type <> 'SELECT'
      AND table_name IN ('groups', 'group_story_progress')), 2),
  ('only members read groups and their progress', (
    SELECT count(*) = 2 AND bool_and(cmd = 'SELECT' AND qual LIKE '%get_my_group_id()%')
    FROM pg_policies WHERE schemaname = 'public'
      AND tablename IN ('groups', 'group_story_progress')), 2)
)
SELECT CASE WHEN step = 2 THEN name || ' (step 2)' ELSE name END AS "check",
       CASE WHEN passed THEN 'ok' WHEN step = 2 THEN 'NOT YET' ELSE 'FAILED' END AS result
FROM checks ORDER BY step, name;

-- For reading over: every policy.
SELECT tablename, cmd, policyname, roles, qual, with_check
FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename, cmd, policyname;
