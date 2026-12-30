-- Undoes step 1. Undo step 2 first.
--
-- This puts back the earlier, looser rules. The version of the app that calls the
-- group functions cannot manage groups afterwards. No player data changes, except
-- that the record of failed joins is dropped.

BEGIN;

-- Policies
DROP POLICY IF EXISTS "Players create their own groups" ON public.groups;
DROP POLICY IF EXISTS "Players read groups" ON public.groups;
DROP POLICY IF EXISTS "Members read group progress" ON public.group_story_progress;
DROP POLICY IF EXISTS "Members start a quest" ON public.group_story_progress;
DROP POLICY IF EXISTS "Members abandon a quest" ON public.group_story_progress;
CREATE POLICY "Users can create groups" ON public.groups FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can read groups" ON public.groups FOR SELECT USING (true);
CREATE POLICY "Anyone can update group progress" ON public.group_story_progress
  FOR ALL USING (true);
CREATE POLICY "Anyone can read group progress" ON public.group_story_progress
  FOR SELECT USING (true);

-- Triggers, constraints and the index
DROP TRIGGER IF EXISTS profiles_guard_write ON public.profiles;
DROP TRIGGER IF EXISTS profiles_guard_text ON public.profiles;
DROP TRIGGER IF EXISTS user_habits_guard_text ON public.user_habits;
DROP TRIGGER IF EXISTS habit_logs_guard_text ON public.habit_logs;
DROP TRIGGER IF EXISTS user_inventory_guard_text ON public.user_inventory;
DROP FUNCTION IF EXISTS public.guard_profile_write();
DROP FUNCTION IF EXISTS public.guard_text();
ALTER TABLE public.groups DROP CONSTRAINT IF EXISTS groups_name_format;
ALTER TABLE public.feedback DROP CONSTRAINT IF EXISTS feedback_message_length;
DROP INDEX IF EXISTS public.groups_invite_code_key;

-- Functions
DROP FUNCTION IF EXISTS public.create_group(text);
DROP FUNCTION IF EXISTS public.join_group(text);
DROP FUNCTION IF EXISTS public.join_group_result();
DROP FUNCTION IF EXISTS public.leave_group();
DROP FUNCTION IF EXISTS public.start_group_quest(integer);
DROP FUNCTION IF EXISTS public.abandon_group_quest(integer);
DROP FUNCTION IF EXISTS public.increment_group_progress(uuid, integer, integer);

DO $$
DECLARE
  undo record;
BEGIN
  FOR undo IN SELECT restore_sql FROM app_private.hardening_undo LOOP
    EXECUTE undo.restore_sql;
  END LOOP;
END $$;

GRANT EXECUTE ON FUNCTION public.delete_user(), public.enforce_group_member_cap(),
  public.increment_group_progress(uuid, integer, integer)
  TO PUBLIC, anon, authenticated, service_role;

-- Grants. Revoking first clears the column grants.
REVOKE INSERT, UPDATE ON public.profiles, public.groups FROM authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES GRANT EXECUTE ON FUNCTIONS TO PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;

DROP SCHEMA app_private CASCADE;

COMMIT;
