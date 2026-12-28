-- Undoes step 2 and leaves step 1 in place.
--
-- The replaced invite codes stay replaced: the old ones are not kept. An app version
-- from before the group functions takes 6 characters only, so it cannot join a group
-- by a longer code. New groups get short codes again. Applying step 2 again replaces
-- every code once more, because all of them are readable in between.

BEGIN;

GRANT UPDATE (group_id) ON public.profiles TO authenticated;

GRANT INSERT (name, created_by) ON public.groups TO authenticated;
DROP POLICY IF EXISTS "Members read their group" ON public.groups;
DROP POLICY IF EXISTS "Players create their own groups" ON public.groups;
DROP POLICY IF EXISTS "Players read groups" ON public.groups;
CREATE POLICY "Players create their own groups" ON public.groups
  FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());
CREATE POLICY "Players read groups" ON public.groups
  FOR SELECT TO authenticated USING (true);
ALTER TABLE public.groups ALTER COLUMN invite_code
  SET DEFAULT upper(substr(md5(random()::text), 1, 6));

GRANT INSERT, DELETE ON public.group_story_progress TO authenticated;
DROP POLICY IF EXISTS "Members start a quest" ON public.group_story_progress;
DROP POLICY IF EXISTS "Members abandon a quest" ON public.group_story_progress;
CREATE POLICY "Members start a quest" ON public.group_story_progress
  FOR INSERT TO authenticated
  WITH CHECK (group_id = public.get_my_group_id() AND current_count = 0 AND NOT is_completed);
CREATE POLICY "Members abandon a quest" ON public.group_story_progress
  FOR DELETE TO authenticated USING (group_id = public.get_my_group_id());

COMMIT;
