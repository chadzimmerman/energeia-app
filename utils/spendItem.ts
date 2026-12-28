import { supabase } from "./supabase";

/**
 * Uses up an item for what it gives: the profile changes, then the item goes.
 *
 * Throws if the profile did not change, and then the item is still there. A write
 * that matches no row is not an error to the database, so the row is read back.
 *
 * Returns whether the item was removed. False means the profile did change.
 */
export async function spendItem(
  userId: string,
  inventoryId: string,
  columns: Record<string, unknown>,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("profiles")
    .update(columns)
    .eq("id", userId)
    .select("id")
    .single();
  if (error || !data) throw error || new Error("Profile not found.");

  const { error: removeError } = await supabase
    .from("user_inventory")
    .delete()
    .eq("id", inventoryId);
  if (removeError) console.error("Item not removed:", removeError.message);
  return !removeError;
}
