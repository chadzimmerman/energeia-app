import { supabase } from "./supabase";
import { grantAchievement } from "./grantAchievement";
import { SEASON_LABELS, type MarketItem } from "./market";

type PurchasedItem = Pick<MarketItem, "id" | "price" | "type" | "display_slot" | "set_group">;

interface IdRow {
  id: string;
}

/**
 * Reads the balance and refuses the purchase if it no longer covers the price.
 *
 * The balance on screen comes from the render that opened the modal and can
 * have moved since. Because the deduct sets an absolute value rather than
 * decrementing, a stale figure would overwrite whatever really happened in
 * between. Checked before the inventory insert, so a rejected purchase does not
 * leave the player holding an item they never paid for.
 *
 * This narrows the window; it does not close it. Two purchases racing still
 * both read, both check, and both write. Only a server-side purchase RPC that
 * reads the price, checks the balance and decrements in one statement fixes
 * that. See docs/SECURITY-AUDIT.md finding 3.
 */
async function readBalanceCovering(userId: string | null, price: number): Promise<number> {
  const { data, error } = await supabase
    .from("profiles")
    .select("energeia_currency")
    .eq("id", userId)
    .single();
  if (error) throw error;

  const balance = data?.energeia_currency ?? 0;
  if (balance < price) throw new Error("Not enough Energeia for this item.");
  return balance;
}

/** The inventory row holding an earlier stage of this set, if there is one. */
async function findOwnedStage(userId: string | null, setGroup: string): Promise<IdRow | null> {
  const { data: groupItems } = await supabase
    .from("items_master")
    .select("id")
    .eq("set_group", setGroup);

  const { data: owned } = await supabase
    .from("user_inventory")
    .select("id")
    .eq("user_id", userId)
    .in(
      "item_master_id",
      (groupItems ?? []).map((row: IdRow) => row.id),
    )
    .maybeSingle();
  return owned;
}

/** Adds the item. A later stage of a character set replaces the earlier one. */
async function addToInventory(userId: string | null, item: PurchasedItem): Promise<void> {
  const earlierStage =
    item.display_slot === "character_set" && item.set_group
      ? await findOwnedStage(userId, item.set_group)
      : null;

  const inventory = supabase.from("user_inventory");
  const { error } = earlierStage
    ? await inventory.update({ item_master_id: item.id }).eq("id", earlierStage.id)
    : await inventory.insert({ user_id: userId, item_master_id: item.id });
  if (error) throw error;
}

async function deduct(userId: string | null, balance: number): Promise<void> {
  const { error } = await supabase
    .from("profiles")
    .update({ energeia_currency: balance })
    .eq("id", userId);
  if (error) throw error;
}

/** Whether every item is owned. An empty or unread collection is never complete. */
export function ownsAll(items: IdRow[] | null, ownedIds: Set<string>): boolean {
  return !!items?.length && items.every((item) => ownedIds.has(item.id));
}

const itemIds = () => supabase.from("items_master").select("id");

/** Each collection achievement, and the items that have to be owned for it. */
const COLLECTIONS = [
  { achievement: "all_icons", items: () => itemIds().eq("display_slot", "wall") },
  { achievement: "all_items", items: () => itemIds().eq("is_in_market", true) },
  { achievement: "all_winter_gear", items: () => itemIds().eq("season", SEASON_LABELS.winter) },
  { achievement: "all_spring_gear", items: () => itemIds().eq("season", SEASON_LABELS.spring) },
  { achievement: "all_summer_gear", items: () => itemIds().eq("season", SEASON_LABELS.summer) },
  { achievement: "all_autumn_gear", items: () => itemIds().eq("season", SEASON_LABELS.autumn) },
  { achievement: "all_year_gear", items: () => itemIds().not("season", "is", null) },
];

async function grantPurchaseAchievements(userId: string, item: PurchasedItem): Promise<void> {
  if (item.type === "equippable") grantAchievement(userId, "first_weapon");
  if (item.display_slot === "wall") grantAchievement(userId, "first_icon");

  const [inventory, ...collections] = await Promise.all([
    supabase.from("user_inventory").select("item_master_id").eq("user_id", userId),
    ...COLLECTIONS.map((collection) => collection.items()),
  ]);

  const ownedIds = new Set<string>([
    ...((inventory.data ?? []) as { item_master_id: string }[]).map((row) => row.item_master_id),
    item.id,
  ]);

  COLLECTIONS.forEach(({ achievement }, i) => {
    if (ownsAll(collections[i].data as IdRow[] | null, ownedIds)) {
      grantAchievement(userId, achievement);
    }
  });
}

/** Buying a first background also grants the default room, so there is a way back. */
async function grantDefaultRoom(userId: string | null): Promise<void> {
  const { data: defaultRoom } = await supabase
    .from("items_master")
    .select("id")
    .eq("image_path", "bg-grey")
    .maybeSingle();
  if (!defaultRoom) return;

  const { data: alreadyOwned } = await supabase
    .from("user_inventory")
    .select("id")
    .eq("user_id", userId)
    .eq("item_master_id", defaultRoom.id)
    .maybeSingle();
  if (alreadyOwned) return;

  await supabase.from("user_inventory").insert({ user_id: userId, item_master_id: defaultRoom.id });
}

/** Writes a purchase. Throws with a message for the player if it cannot go through. */
export async function purchaseItem(userId: string | null, item: PurchasedItem): Promise<void> {
  const balance = await readBalanceCovering(userId, item.price);
  await addToInventory(userId, item);
  await deduct(userId, balance - item.price);
  if (userId) await grantPurchaseAchievements(userId, item);
  if (item.display_slot === "character_background") await grantDefaultRoom(userId);
}
