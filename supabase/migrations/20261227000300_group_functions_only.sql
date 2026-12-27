-- ============================================================
-- ENERGEIA: Server-side rules, step 2 of 2
--
-- Groups change only through the functions from step 1, and only members can
-- read a group.
--
-- NOT safe for older versions of the app: creating, joining and leaving a group,
-- and starting or abandoning a group quest, stop working in them. Everything else
-- keeps working. Apply it once the version that calls the functions is released.
--
-- Invite codes made before this keep working. To replace them all with the longer
-- kind, run this once afterwards; members see the new code in the app:
--   UPDATE public.groups
--   SET invite_code = upper(encode(extensions.gen_random_bytes(6), 'hex'));
--
-- Undo: supabase/rollback/20261227000300_group_functions_only.down.sql
-- ============================================================

BEGIN;

REVOKE UPDATE (group_id) ON public.profiles FROM authenticated;

REVOKE INSERT, UPDATE, DELETE ON public.groups FROM authenticated;
DROP POLICY IF EXISTS "Players create their own groups" ON public.groups;
DROP POLICY IF EXISTS "Players read groups" ON public.groups;
DROP POLICY IF EXISTS "Members read their group" ON public.groups;
CREATE POLICY "Members read their group" ON public.groups
  FOR SELECT TO authenticated USING (id = public.get_my_group_id());

-- For groups made in the dashboard. create_group sets its own code.
ALTER TABLE public.groups ALTER COLUMN invite_code
  SET DEFAULT upper(encode(extensions.gen_random_bytes(6), 'hex'));

REVOKE INSERT, UPDATE, DELETE ON public.group_story_progress FROM authenticated;
DROP POLICY IF EXISTS "Members start a quest" ON public.group_story_progress;
DROP POLICY IF EXISTS "Members abandon a quest" ON public.group_story_progress;

COMMIT;
