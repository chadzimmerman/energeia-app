import { supabase } from "./supabase";

/**
 * Uses up an item for what it gives: the profile changes, then the item goes.
 *
 * Throws if either write fails. The profile comes first, and the database can
 * refuse it, so a failure never costs the player an item for nothing.
 */
export async function spendItem(
  userId: string,
  inventoryId: string,
  columns: Record<string, unknown>,
): Promise<void> {
  const { error } = await supabase.from("profiles").update(columns).eq("id", userId);
  if (error) throw error;

  const { error: removeError } = await supabase
    .from("user_inventory")
    .delete()
    .eq("id", inventoryId);
  if (removeError) throw removeError;
}
