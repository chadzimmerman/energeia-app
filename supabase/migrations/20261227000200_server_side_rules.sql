-- ============================================================
-- ENERGEIA: Server-side rules, step 1 of 2
--
-- Safe to apply while older versions of the app are installed. Step 2
-- (20261227000300_group_functions_only.sql) is not: read its header first.
--
-- Before: run supabase/checks/preflight.sql and read what it returns.
-- After:  run supabase/checks/verify.sql.
-- Undo:   supabase/rollback/20261227000200_server_side_rules.down.sql
--
-- One transaction, so it applies completely or not at all. It can be run again,
-- but not once step 2 is applied: it would open groups to direct reads and writes
-- again. It refuses in that case. Undo step 2 first.
-- ============================================================

BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
             AND tablename = 'groups' AND policyname = 'Members read their group') THEN
    RAISE EXCEPTION 'Step 2 is already applied. Undo it before running step 1 again.';
  END IF;
END $$;

-- ------------------------------------------------------------
-- 1. A schema the API does not expose
--
-- hardening_undo keeps what this file replaces and the repo has no copy of, so
-- the rollback can put it back.
-- ------------------------------------------------------------

CREATE SCHEMA IF NOT EXISTS app_private;
REVOKE ALL ON SCHEMA app_private FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS app_private.hardening_undo (
  item text PRIMARY KEY,
  restore_sql text NOT NULL
);

CREATE TABLE IF NOT EXISTS app_private.group_join_failures (
  user_id uuid NOT NULL,
  failed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS app_private.group_join_results (
  user_id uuid PRIMARY KEY,
  result text NOT NULL
);
-- Hashes of the invite codes step 2 replaced, so verify.sql can check none came back.
CREATE TABLE IF NOT EXISTS app_private.replaced_invite_codes (
  code_hash bytea PRIMARY KEY
);
CREATE INDEX IF NOT EXISTS group_join_failures_user_idx
  ON app_private.group_join_failures (user_id, failed_at);

REVOKE ALL ON ALL TABLES IN SCHEMA app_private FROM PUBLIC, anon, authenticated;

INSERT INTO app_private.hardening_undo (item, restore_sql)
SELECT 'function ' || p.proname, pg_get_functiondef(p.oid)
FROM pg_proc p
WHERE p.pronamespace = 'public'::regnamespace
  AND p.proname IN ('delete_user', 'get_my_group_id', 'increment_group_progress')
ON CONFLICT (item) DO NOTHING;

INSERT INTO app_private.hardening_undo (item, restore_sql)
SELECT format('policy %s on %s', policyname, tablename),
       format('ALTER POLICY %I ON public.%I TO public', policyname, tablename)
FROM pg_policies
WHERE schemaname = 'public' AND roles = '{public}'
  AND tablename NOT IN ('groups', 'group_story_progress')
ON CONFLICT (item) DO NOTHING;

-- ------------------------------------------------------------
-- 2. Signed-out clients reach no table
--
-- The app reads and writes only after sign-in. The one exception is the version
-- check in app_config, if that table exists.
-- ------------------------------------------------------------

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;

-- A function made later can be called by no client, signed in or not, until it is
-- granted. PUBLIC has its access from Postgres itself, which can only be taken away
-- for every schema at once. Both apply to what the role running this file creates.
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;

DO $$
BEGIN
  IF to_regclass('public.app_config') IS NOT NULL THEN
    ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Anyone can read the app config" ON public.app_config;
    CREATE POLICY "Anyone can read the app config" ON public.app_config
      FOR SELECT TO anon, authenticated USING (true);
    REVOKE ALL ON public.app_config FROM anon, authenticated;
    GRANT SELECT ON public.app_config TO anon, authenticated;
  END IF;
END $$;

-- Row level security does not apply to TRUNCATE, and no client needs these.
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM authenticated;

-- The catalogue is read only.
REVOKE INSERT, UPDATE, DELETE
  ON public.bosses, public.group_quests, public.items_master, public.seasonal_stories
  FROM authenticated;

DO $$
DECLARE
  policy record;
BEGIN
  FOR policy IN
    SELECT policyname, tablename FROM pg_policies
    WHERE schemaname = 'public' AND roles = '{public}'
  LOOP
    EXECUTE format('ALTER POLICY %I ON public.%I TO authenticated',
                   policy.policyname, policy.tablename);
  END LOOP;
END $$;

-- ------------------------------------------------------------
-- 3. profiles: which columns a client can write
--
-- Left out: is_subscriber, subscription_*, created_at, max_energeia. group_id
-- stays until step 2, because older versions of the app join groups by writing it.
--
-- id is writable because creating a profile is an upsert, and Postgres asks for
-- UPDATE on every column an upsert names. The trigger below stops it changing.
-- ------------------------------------------------------------

REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM authenticated;

GRANT INSERT (id, username, handle, player_class, character_image_path, level,
              current_health, max_health, base_max_health, current_energeia,
              energeia_currency, data_version)
  ON public.profiles TO authenticated;
GRANT UPDATE (id, username, handle, player_class, character_image_path, level,
              current_health, max_health, base_max_health, current_energeia,
              energeia_currency, data_version, group_id)
  ON public.profiles TO authenticated;

-- ------------------------------------------------------------
-- 4. profiles: bounds on the game's numbers
--
-- The app works out scores itself and writes the result, so the database cannot
-- tell an earned level from an invented one. These bounds stop impossible values
-- and large jumps. They do not stop a player who writes many small ones: that
-- needs scoring to move into database functions.
--
-- The largest step the app takes today is a few levels and a few hundred energeia.
-- Only a changed value is checked, so a row past a cap still loads, spends and takes
-- damage, but every gain is refused until it is under the cap. preflight.sql lists
-- such rows. A press earns tens of currency at most, so a million is far out of reach
-- of play, and a higher cap would only allow a larger invented balance.
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.check_stat(
  stat text, was numeric, becomes numeric, max_gain numeric, cap numeric
) RETURNS void
LANGUAGE plpgsql IMMUTABLE SET search_path = ''
AS $$
BEGIN
  IF becomes IS NOT DISTINCT FROM was THEN
    RETURN;
  END IF;
  IF becomes IS NULL OR becomes < 0
     OR (becomes > coalesce(was, 0) AND (becomes > cap OR becomes - coalesce(was, 0) > max_gain))
  THEN
    RAISE EXCEPTION '% is out of range', stat USING ERRCODE = 'check_violation';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_profile_write() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  is_new boolean := TG_OP = 'INSERT';
  was public.profiles;
BEGIN
  -- Signup, the functions below and the dashboard run as other roles.
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF is_new THEN
    -- A new profile starts at the beginning.
    was.level := 1;
    was.current_health := 100;
    was.max_health := 100;
    was.base_max_health := 100;
    was.current_energeia := 0;
    was.energeia_currency := 0;
  ELSE
    was := OLD;
    IF NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION 'id cannot be changed' USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  PERFORM app_private.check_stat('level', was.level::numeric, NEW.level::numeric,
    CASE WHEN is_new THEN 0 ELSE 10 END, 1000);
  PERFORM app_private.check_stat('energeia_currency', was.energeia_currency::numeric, NEW.energeia_currency::numeric,
    CASE WHEN is_new THEN 0 ELSE 1000 END, 1000000);
  PERFORM app_private.check_stat('current_energeia', was.current_energeia::numeric, NEW.current_energeia::numeric,
    CASE WHEN is_new THEN 0 ELSE 25000 END, 25000);
  PERFORM app_private.check_stat('base_max_health', was.base_max_health::numeric, NEW.base_max_health::numeric,
    CASE WHEN is_new THEN 0 ELSE 1000 END, 100000);
  PERFORM app_private.check_stat('max_health', was.max_health::numeric, NEW.max_health::numeric,
    CASE WHEN is_new THEN 0 ELSE 1000 END, 100000);
  PERFORM app_private.check_stat('current_health', was.current_health::numeric, NEW.current_health::numeric,
    CASE WHEN is_new THEN 0 ELSE 100000 END, 100000);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_guard_write ON public.profiles;
CREATE TRIGGER profiles_guard_write BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_write();

-- ------------------------------------------------------------
-- 5. Text limits
--
-- The same caps as utils/textLimits.ts, utils/username.ts and utils/petNaming.ts.
--
-- groups and feedback rows are not edited after they are written, so a CHECK does
-- the job. It is added NOT VALID and validated after, and older feedback that does
-- not fit is left as it is.
--
-- The other tables use a trigger. Even a NOT VALID check runs again on every
-- update of a row, so a habit with a long title from before the cap could not be
-- scored any more. The trigger looks only at text that changed, and lets text
-- that was already long be shortened a little at a time, as the app does.
-- ------------------------------------------------------------

-- A group whose name breaks the rule could not be updated at all, which would stop
-- its code being replaced and its creator's account being deleted. So those names
-- are cleaned first, the way the app already shows them. The rollback restores them.
ALTER TABLE public.groups DROP CONSTRAINT IF EXISTS groups_name_format;

WITH cleaned AS (
  SELECT id, name AS was, coalesce(nullif(btrim(left(regexp_replace(
    name, '[\u0001-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]', '', 'g'), 40)), ''), 'Group') AS becomes
  FROM public.groups
  WHERE char_length(name) NOT BETWEEN 1 AND 40
     OR name ~ '[\u0001-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]'
), saved AS (
  INSERT INTO app_private.hardening_undo (item, restore_sql)
  SELECT 'group name ' || id,
         format('UPDATE public.groups SET name = %L WHERE id = %L AND name = %L', was, id, becomes)
  FROM cleaned
  ON CONFLICT (item) DO NOTHING
)
UPDATE public.groups SET name = cleaned.becomes FROM cleaned WHERE groups.id = cleaned.id;

ALTER TABLE public.groups ADD CONSTRAINT groups_name_format
  CHECK (char_length(name) BETWEEN 1 AND 40 AND name !~ '[\u0001-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]')
  NOT VALID;
ALTER TABLE public.feedback DROP CONSTRAINT IF EXISTS feedback_message_length;
ALTER TABLE public.feedback ADD CONSTRAINT feedback_message_length
  CHECK (char_length(message) BETWEEN 1 AND 4000) NOT VALID;

ALTER TABLE public.groups VALIDATE CONSTRAINT groups_name_format;
DO $$
BEGIN
  ALTER TABLE public.feedback VALIDATE CONSTRAINT feedback_message_length;
EXCEPTION WHEN check_violation THEN
  RAISE WARNING 'feedback_message_length applies to new rows only: an older row breaks it.';
END $$;

-- Arguments: column, cap, pattern the text must not match (or ''), repeated.
CREATE OR REPLACE FUNCTION public.guard_text() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  new_row jsonb := to_jsonb(NEW);
  old_row jsonb := CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE '{}'::jsonb END;
  field text;
  becomes text;
  was text;
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;
  FOR i IN 0 .. TG_NARGS / 3 - 1 LOOP
    field := TG_ARGV[i * 3];
    becomes := new_row ->> field;
    was := old_row ->> field;
    CONTINUE WHEN becomes IS NULL OR becomes = was;
    IF char_length(becomes) > greatest(TG_ARGV[i * 3 + 1]::integer, char_length(was)) THEN
      RAISE EXCEPTION '% is too long', field USING ERRCODE = 'check_violation';
    END IF;
    IF TG_ARGV[i * 3 + 2] <> '' AND becomes ~ TG_ARGV[i * 3 + 2] THEN
      RAISE EXCEPTION '% has characters that are not allowed', field
        USING ERRCODE = 'check_violation';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;

-- A handle is a lowercased username, which can be longer than the username.
DROP TRIGGER IF EXISTS profiles_guard_text ON public.profiles;
CREATE TRIGGER profiles_guard_text BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_text(
    'username', '30', '^\s*$|[\u0001-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]',
    'handle', '60', '^\s*$|[\u0001-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]',
    'player_class', '30', '[^A-Za-z_ -]',
    'character_image_path', '100', '[^A-Za-z0-9_-]');

DROP TRIGGER IF EXISTS user_habits_guard_text ON public.user_habits;
CREATE TRIGGER user_habits_guard_text BEFORE INSERT OR UPDATE ON public.user_habits
  FOR EACH ROW EXECUTE FUNCTION public.guard_text('title', '100', '', 'notes', '2000', '');

DROP TRIGGER IF EXISTS habit_logs_guard_text ON public.habit_logs;
CREATE TRIGGER habit_logs_guard_text BEFORE INSERT OR UPDATE ON public.habit_logs
  FOR EACH ROW EXECUTE FUNCTION public.guard_text('notes', '2000', '');

DROP TRIGGER IF EXISTS user_inventory_guard_text ON public.user_inventory;
CREATE TRIGGER user_inventory_guard_text BEFORE INSERT OR UPDATE ON public.user_inventory
  FOR EACH ROW EXECUTE FUNCTION public.guard_text('pet_name', '24', '[\u0001-\u001F\u007F-\u009F]');

-- ------------------------------------------------------------
-- 6. Groups: policies for signed-in players, members only where the older app allows
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_my_group_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT group_id FROM public.profiles WHERE id = auth.uid() $$;

CREATE UNIQUE INDEX IF NOT EXISTS groups_invite_code_key ON public.groups (invite_code);

-- The code is not a column a client can choose.
REVOKE INSERT, UPDATE, DELETE ON public.groups FROM authenticated;
GRANT INSERT (name, created_by) ON public.groups TO authenticated;
DROP POLICY IF EXISTS "Users can create groups" ON public.groups;
DROP POLICY IF EXISTS "Anyone can read groups" ON public.groups;
DROP POLICY IF EXISTS "Players create their own groups" ON public.groups;
DROP POLICY IF EXISTS "Players read groups" ON public.groups;
CREATE POLICY "Players create their own groups" ON public.groups
  FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());
-- The older app looks a group up by its code before joining. Step 2 closes this.
CREATE POLICY "Players read groups" ON public.groups
  FOR SELECT TO authenticated USING (true);

REVOKE UPDATE ON public.group_story_progress FROM authenticated;
DROP POLICY IF EXISTS "Anyone can update group progress" ON public.group_story_progress;
DROP POLICY IF EXISTS "Anyone can read group progress" ON public.group_story_progress;
DROP POLICY IF EXISTS "Members read group progress" ON public.group_story_progress;
DROP POLICY IF EXISTS "Members start a quest" ON public.group_story_progress;
DROP POLICY IF EXISTS "Members abandon a quest" ON public.group_story_progress;
CREATE POLICY "Members read group progress" ON public.group_story_progress
  FOR SELECT TO authenticated USING (group_id = public.get_my_group_id());
CREATE POLICY "Members start a quest" ON public.group_story_progress
  FOR INSERT TO authenticated
  WITH CHECK (group_id = public.get_my_group_id() AND current_count = 0 AND NOT is_completed);
CREATE POLICY "Members abandon a quest" ON public.group_story_progress
  FOR DELETE TO authenticated USING (group_id = public.get_my_group_id());

-- ------------------------------------------------------------
-- 7. Group functions
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.new_invite_code() RETURNS text
LANGUAGE sql VOLATILE SET search_path = ''
AS $$ SELECT upper(encode(extensions.gen_random_bytes(6), 'hex')) $$;

-- The caller, with their profile locked so two calls at once run in turn.
CREATE OR REPLACE FUNCTION app_private.lock_my_profile() RETURNS public.profiles
LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  me public.profiles;
BEGIN
  SELECT * INTO me FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF me.id IS NULL THEN
    RAISE EXCEPTION 'Not signed in' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN me;
END;
$$;

/* Creates a group with the caller in it. Returns the group's id. */
CREATE OR REPLACE FUNCTION public.create_group(group_name text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  me public.profiles := app_private.lock_my_profile();
  created uuid;
BEGIN
  IF me.group_id IS NOT NULL THEN
    RAISE EXCEPTION 'Already in a group' USING ERRCODE = 'check_violation';
  END IF;
  IF (SELECT count(*) FROM public.groups
      WHERE created_by = me.id AND created_at > now() - interval '1 day') >= 10 THEN
    RAISE EXCEPTION 'Too many groups created today' USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.groups (name, created_by, invite_code)
  VALUES (btrim(group_name), me.id, app_private.new_invite_code())
  RETURNING id INTO created;
  UPDATE public.profiles SET group_id = created WHERE id = me.id;
  RETURN created;
END;
$$;

-- Returns joined, not_found, full, already_in_group or rate_limited. Only a wrong
-- code counts towards the limit of ten an hour.
CREATE OR REPLACE FUNCTION app_private.try_join(me public.profiles, code text) RETURNS text
LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  wanted bytea := sha256(convert_to(upper(btrim(coalesce(code, ''))), 'UTF8'));
  found_id uuid;
BEGIN
  IF me.group_id IS NOT NULL THEN
    RETURN 'already_in_group';
  END IF;
  IF (SELECT count(*) FROM app_private.group_join_failures
      WHERE user_id = me.id AND failed_at > now() - interval '1 hour') >= 10 THEN
    RETURN 'rate_limited';
  END IF;

  -- Hashes are compared so the time taken says nothing about a near miss.
  SELECT id INTO found_id FROM public.groups
  WHERE sha256(convert_to(invite_code, 'UTF8')) = wanted;
  IF found_id IS NULL THEN
    DELETE FROM app_private.group_join_failures
    WHERE user_id = me.id AND failed_at < now() - interval '1 day';
    INSERT INTO app_private.group_join_failures (user_id) VALUES (me.id);
    RETURN 'not_found';
  END IF;

  BEGIN
    UPDATE public.profiles SET group_id = found_id WHERE id = me.id;
  EXCEPTION WHEN check_violation THEN
    RETURN 'full'; -- from enforce_group_member_cap
  END;
  RETURN 'joined';
END;
$$;

/*
 * Joins the group with this invite code, if it can. What came of it is in
 * join_group_result.
 *
 * It returns nothing, on purpose. The caller can make the request fail after this
 * has run, which undoes the record of a wrong code along with everything else. So
 * the outcome must not be in the same response: a request that is undone then also
 * tells the caller nothing, and one that is kept counts.
 *
 * What is left: how long a request takes can still hint at the outcome, and the
 * limit is per account. Step 2 replaces the short codes, and a 12-character one
 * has too many possibilities for either to help.
 */
CREATE OR REPLACE FUNCTION public.join_group(code text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  me public.profiles := app_private.lock_my_profile();
BEGIN
  INSERT INTO app_private.group_join_results (user_id, result)
  VALUES (me.id, app_private.try_join(me, code))
  ON CONFLICT (user_id) DO UPDATE SET result = excluded.result;
END;
$$;

/* What the caller's last join_group did: see try_join. Null if there was none. */
CREATE OR REPLACE FUNCTION public.join_group_result() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT result FROM app_private.group_join_results WHERE user_id = auth.uid() $$;

CREATE OR REPLACE FUNCTION public.leave_group() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  me public.profiles := app_private.lock_my_profile();
BEGIN
  UPDATE public.profiles SET group_id = NULL WHERE id = me.id;
END;
$$;

/* Starts a quest for the caller's group, and uses up one of the caller's notices. */
CREATE OR REPLACE FUNCTION public.start_group_quest(quest integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  me public.profiles := app_private.lock_my_profile();
  notice record;
BEGIN
  IF me.group_id IS NULL THEN
    RAISE EXCEPTION 'Not in a group' USING ERRCODE = 'insufficient_privilege';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('group_quest:' || me.group_id::text));
  IF EXISTS (SELECT 1 FROM public.group_story_progress
             WHERE group_id = me.group_id AND NOT coalesce(is_completed, false)) THEN
    RAISE EXCEPTION 'A quest is already under way' USING ERRCODE = 'check_violation';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.group_quests
                 WHERE id = quest AND part_number = 1 AND previous_part_id IS NULL) THEN
    RAISE EXCEPTION 'No such quest' USING ERRCODE = 'check_violation';
  END IF;

  SELECT held.id, held.quantity INTO notice
  FROM public.user_inventory held
  JOIN public.items_master item ON item.id = held.item_master_id
  WHERE held.user_id = me.id AND item.image_path = 'help-wanted-scroll' AND held.quantity > 0
  LIMIT 1 FOR UPDATE OF held;
  IF notice.id IS NULL THEN
    RAISE EXCEPTION 'No quest notice' USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.group_story_progress (group_id, quest_id, current_count, is_completed)
  VALUES (me.group_id, quest, 0, false);
  IF notice.quantity > 1 THEN
    UPDATE public.user_inventory SET quantity = quantity - 1 WHERE id = notice.id;
  ELSE
    DELETE FROM public.user_inventory WHERE id = notice.id;
  END IF;
END;
$$;

/* Ends a quest the caller's group has not finished. */
CREATE OR REPLACE FUNCTION public.abandon_group_quest(quest integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  me public.profiles := app_private.lock_my_profile();
BEGIN
  DELETE FROM public.group_story_progress
  WHERE group_id = me.group_id AND quest_id = quest AND NOT coalesce(is_completed, false);
END;
$$;

-- Dropped first, because the names of its arguments and its result may differ.
-- No version of the app calls it, so no client is granted it either. It checks
-- membership for when one does.
DROP FUNCTION IF EXISTS public.increment_group_progress(uuid, integer, integer);
CREATE FUNCTION public.increment_group_progress(
  p_group_id uuid, p_quest_id integer, p_amount integer
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  me public.profiles := app_private.lock_my_profile();
BEGIN
  IF me.group_id IS NULL OR me.group_id IS DISTINCT FROM p_group_id THEN
    RAISE EXCEPTION 'Not a member of this group' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_amount IS NULL OR p_amount NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Amount is out of range' USING ERRCODE = 'check_violation';
  END IF;
  UPDATE public.group_story_progress progress
  SET current_count = least(progress.current_count + p_amount, quest.required_count),
      is_completed = progress.current_count + p_amount >= quest.required_count
  FROM public.group_quests quest
  WHERE quest.id = progress.quest_id
    AND progress.group_id = p_group_id
    AND progress.quest_id = p_quest_id
    AND NOT coalesce(progress.is_completed, false);
END;
$$;

-- ------------------------------------------------------------
-- 8. Deleting an account
--
-- Names every table rather than relying on foreign keys to cascade, because the
-- live keys are not in the repo. A group passes to another member, or goes if
-- there is none.
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.delete_user() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'Not signed in' USING ERRCODE = 'insufficient_privilege';
  END IF;

  DELETE FROM public.habit_logs WHERE user_id = me;
  DELETE FROM public.user_habits WHERE user_id = me;
  DELETE FROM public.user_inventory WHERE user_id = me;
  DELETE FROM public.user_achievements WHERE user_id = me;
  DELETE FROM public.user_story_progress WHERE user_id = me;
  DELETE FROM public.user_boss_progress WHERE user_id = me;
  DELETE FROM public.feedback WHERE user_id = me;
  DELETE FROM app_private.group_join_failures WHERE user_id = me;
  DELETE FROM app_private.group_join_results WHERE user_id = me;

  UPDATE public.groups owned
  SET created_by = (SELECT id FROM public.profiles
                    WHERE group_id = owned.id AND id <> me LIMIT 1)
  WHERE created_by = me
    AND EXISTS (SELECT 1 FROM public.profiles WHERE group_id = owned.id AND id <> me);
  UPDATE public.profiles SET group_id = NULL WHERE id = me;
  DELETE FROM public.group_story_progress
  WHERE group_id IN (SELECT id FROM public.groups WHERE created_by = me);
  DELETE FROM public.groups WHERE created_by = me;

  DELETE FROM public.profiles WHERE id = me;
  DELETE FROM auth.users WHERE id = me;
END;
$$;

-- ------------------------------------------------------------
-- 9. Who can call what
-- ------------------------------------------------------------

DO $$
DECLARE
  fn record;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure AS signature,
           p.prorettype = 'trigger'::regtype AS is_trigger
    FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f'
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', fn.signature);
    IF fn.is_trigger THEN
      EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM authenticated', fn.signature);
    END IF;
  END LOOP;
END $$;

-- The profile trigger runs as the player and calls check_stat, so that needs access.
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA app_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA app_private TO authenticated;
GRANT EXECUTE ON FUNCTION app_private.check_stat(text, numeric, numeric, numeric, numeric)
  TO authenticated;

GRANT EXECUTE ON FUNCTION
  public.get_my_group_id(), public.create_group(text), public.join_group(text),
  public.join_group_result(), public.leave_group(), public.start_group_quest(integer),
  public.abandon_group_quest(integer), public.delete_user()
  TO authenticated;
REVOKE EXECUTE ON FUNCTION public.increment_group_progress(uuid, integer, integer)
  FROM authenticated;

COMMIT;
