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
-- It also replaces the invite code of every group. A code shared before this stops
-- working; members see the new one in the app.
--
-- Undo: supabase/rollback/20261227000300_group_functions_only.down.sql
-- ============================================================

BEGIN;

-- Until this file is applied every signed-in player can read every code, long ones
-- included, so all of them are replaced. The lock keeps a group from being created
-- or read in between. Applied a second time, the policy is gone and the codes stay.
-- Step 1 made every group name valid, so no row can stop this. Two equal codes are
-- next to impossible, and the unique index would undo the whole file.
LOCK TABLE public.groups IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
             AND tablename = 'groups' AND policyname = 'Players read groups') THEN
    INSERT INTO app_private.replaced_invite_codes (code_hash)
    SELECT sha256(convert_to(invite_code, 'UTF8')) FROM public.groups
    WHERE invite_code IS NOT NULL
    ON CONFLICT DO NOTHING;
    UPDATE public.groups SET invite_code = app_private.new_invite_code();
  END IF;
END $$;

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
