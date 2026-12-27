import { supabase } from "./supabase";

/**
 * What the Scroll of Undoing does: back to level 1 with no class.
 *
 * Class gear comes off first, then the profile resets, and the scroll goes
 * last, so a failure partway leaves the player able to try again.
 */
export async function resetCharacter(userId: string, scrollInventoryId: string): Promise<void> {
  const { data: equipped } = await supabase
    .from("user_inventory")
    .select("id, item:item_master_id(required_class)")
    .eq("user_id", userId)
    .eq("is_equipped", true);
  const classGearIds = ((equipped ?? []) as any[])
    .filter((row) => row.item?.required_class)
    .map((row) => row.id);
  if (classGearIds.length > 0) {
    await supabase.from("user_inventory").update({ is_equipped: false }).in("id", classGearIds);
  }

  await supabase
    .from("profiles")
    .update({
      level: 1,
      energeia_currency: 0,
      current_energeia: 0,
      // Both, or the next profile load derives max_health back up from the
      // untouched base.
      base_max_health: 100,
      max_health: 100,
      current_health: 100,
      player_class: null,
      character_image_path: null,
    })
    .eq("id", userId);

  await supabase.from("user_inventory").delete().eq("id", scrollInventoryId);
}
