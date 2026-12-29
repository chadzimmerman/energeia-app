-- ============================================================
-- ENERGEIA: Consumable buffs (Beeswax Candle)
--
-- NOT YET APPLIED. The owner runs this in the Supabase SQL Editor.
-- Never run `supabase db push` for this file.
--
-- Items with buff_hours set become a timed buff when used: for that
-- many hours, each positive habit press earns +1 energeia and +1 coin.
-- Using another one while active extends the buff from its end.
--
-- Idempotent: safe to run more than once.
-- ============================================================

BEGIN;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS buff_until timestamptz;

ALTER TABLE public.items_master ADD COLUMN IF NOT EXISTS buff_hours integer
  CHECK (buff_hours BETWEEN 1 AND 168);

-- The Beeswax Candle.
UPDATE public.items_master SET buff_hours = 24
  WHERE id = '63537178-f4ff-4bcd-8572-fd71244c6a24';

-- Uses one consumable from the caller's bag and starts or extends their buff.
-- Returns the new end time. The whole change happens in one transaction, so the
-- item is never spent without the buff, or the other way round.
CREATE OR REPLACE FUNCTION public.use_consumable(inventory_id uuid)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  me uuid;
  held record;
  ends timestamptz;
BEGIN
  SELECT id INTO me FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF me IS NULL THEN
    RAISE EXCEPTION 'Not signed in' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT inv.id, inv.quantity, item.buff_hours INTO held
  FROM public.user_inventory inv
  JOIN public.items_master item ON item.id = inv.item_master_id
  WHERE inv.id = inventory_id
    AND inv.user_id = me
    AND item.type = 'consumable'
    AND item.buff_hours IS NOT NULL
  FOR UPDATE OF inv;
  IF held.id IS NULL THEN
    RAISE EXCEPTION 'No such item' USING ERRCODE = 'check_violation';
  END IF;

  IF held.quantity > 1 THEN
    UPDATE public.user_inventory SET quantity = quantity - 1 WHERE id = held.id;
  ELSE
    DELETE FROM public.user_inventory WHERE id = held.id;
  END IF;

  UPDATE public.profiles
    SET buff_until = greatest(now(), buff_until) + make_interval(hours => held.buff_hours)
    WHERE id = me
    RETURNING buff_until INTO ends;
  RETURN ends;
END $$;

REVOKE EXECUTE ON FUNCTION public.use_consumable(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.use_consumable(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
