import { supabase } from "./supabase";
import { canRenamePet, consumesFreeRename } from "./petNaming";

export interface RenameResult {
  /** False when the live count shows the free rename is already spent. */
  renamed: boolean;
  renameCount: number;
}

/**
 * Renames a pet, deciding from the count in the database.
 *
 * Another device may have renamed this pet since the screen loaded, and a blind
 * renameCount + 1 would write 1 again instead of 2, handing out a second free
 * rename, which is the loophole the count exists to close.
 */
export async function renamePet(
  inventoryId: string,
  name: string,
  isSubscriber: boolean,
): Promise<RenameResult> {
  const { data: live, error: readError } = await supabase
    .from("user_inventory")
    .select("pet_rename_count")
    .eq("id", inventoryId)
    .single();
  if (readError) throw readError;

  const count = live?.pet_rename_count ?? 0;
  const verdict = canRenamePet(count, isSubscriber);
  if (!verdict.allowed) return { renamed: false, renameCount: count };

  // A subscriber's rename does not spend the free one.
  const nextCount = consumesFreeRename(verdict) ? count + 1 : count;

  const { error } = await supabase
    .from("user_inventory")
    .update({ pet_name: name, pet_rename_count: nextCount })
    .eq("id", inventoryId);
  if (error) throw error;

  return { renamed: true, renameCount: nextCount };
}
