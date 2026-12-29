-- Undoes 20261229000600_consumable_buff.sql.
--
-- Drops the function and clears the candle's buff settings. The two columns stay:
-- released app versions select them by name, so dropping them would break those
-- clients. Applying the migration again restores everything.

BEGIN;

DROP FUNCTION IF EXISTS public.use_consumable(uuid);

UPDATE public.items_master SET buff_hours = NULL;
UPDATE public.profiles SET buff_until = NULL;

NOTIFY pgrst, 'reload schema';

COMMIT;
