import type { ImageSourcePropType } from "react-native";
import { canWear, normalizeClass, type Wearer } from "./playerIdentity";
import { gainEnergeia } from "./leveling";

/** The player's bag: how rows become items, and what using one does. */

export interface Item {
  id: string; // The user_inventory row ID (UUID)
  item_id: string; // The actual item type ID (e.g., "1", "2")
  quantity: number;
  name: string;
  energeiaNumber: number; // Base value (base_energeia_cost from DB)
  is_equipped: boolean;
  isLocked: boolean;
  requiredClass: string | null;
  requiredGender: string | null;
  isUsable: boolean;
  imageSource: ImageSourcePropType;
  type: "consumable" | "equippable";
  display_slot: string | null;
  image_path: string | null;
  is_quest_reward: boolean;
  flavorText: string;
  description: string;
  hiddenBonus: {
    stat: "energeia" | "defense" | "health" | "currency";
    buff: number;
  };
}

export interface InventoryMasterRow {
  id: string;
  name: string;
  flavor_text: string;
  description: string;
  base_energeia_cost: number;
  type: "consumable" | "equippable" | "animal";
  image_path: string | null;
  display_slot: string | null;
  is_quest_reward: boolean | null;
  hidden_stat_type: Item["hiddenBonus"]["stat"];
  hidden_buff_value: number;
  required_class: string | null;
  gender: string | null;
}

export interface InventoryRow {
  id: string;
  is_equipped: boolean | null;
  is_locked: boolean | null;
  item: InventoryMasterRow | null;
}

// Animals live in the stable, and room backgrounds are not on sale yet.
const isShown = (master: InventoryMasterRow) =>
  master.type !== "animal" && master.display_slot !== "character_background";

function toItem(
  row: InventoryRow,
  master: InventoryMasterRow,
  imageSource: ImageSourcePropType,
): Item {
  return {
    id: row.id,
    item_id: master.id,
    quantity: 1,
    name: master.name,
    imageSource,
    energeiaNumber: master.base_energeia_cost,
    type: master.type as Item["type"],
    display_slot: master.display_slot,
    image_path: master.image_path,
    is_quest_reward: master.is_quest_reward ?? false,
    is_equipped: row.is_equipped ?? false,
    isLocked: row.is_locked ?? false,
    isUsable: true,
    flavorText: master.flavor_text,
    description: master.description,
    requiredClass: master.required_class,
    requiredGender: master.gender,
    hiddenBonus: { stat: master.hidden_stat_type, buff: master.hidden_buff_value },
  };
}

/**
 * Turns inventory rows into bag items, stacking consumables.
 *
 * Equippables stay separate, so one sword can be equipped and another not.
 */
export function groupInventory(
  rows: InventoryRow[],
  imageFor: (master: InventoryMasterRow) => ImageSourcePropType,
): Item[] {
  const items = new Map<string, Item>();
  for (const row of rows) {
    const master = row.item;
    if (!master || !isShown(master)) continue;

    const key = master.type === "consumable" ? master.id : row.id;
    const stacked = items.get(key);
    if (stacked) stacked.quantity += 1;
    else items.set(key, toItem(row, master, imageFor(master)));
  }
  return [...items.values()];
}

/** Whether this player's class and gender can equip the item. */
export const isWearable = (item: Item, wearer: Wearer) =>
  canWear(normalizeClass(item.requiredClass), item.requiredGender, wearer);

const sortRank = (item: Item) => {
  if (item.is_equipped) return 2;
  return item.isUsable ? 1 : 0;
};

/** Marks what the player can wear, and puts equipped items first and unusable last. */
export function sortForWearer(items: Item[], wearer: Wearer): Item[] {
  return items
    .map((item) => ({ ...item, isUsable: isWearable(item, wearer) }))
    .sort((a, b) => sortRank(b) - sortRank(a));
}

/** Equipped items that must come off before this one goes on: one per sprite slot. */
export function itemsToSwapOut(item: Item, inventory: Item[]): Item[] {
  if (!item.display_slot?.startsWith("character_")) return [];
  return inventory.filter(
    (other) =>
      other.display_slot === item.display_slot && other.id !== item.id && other.is_equipped,
  );
}

interface ConsumerStats {
  current_energeia: number;
  energeia_currency: number;
  level: number;
  current_health: number;
  max_health: number;
}

/** The profile fields a consumable changes, or null if it does nothing when used. */
export function consumableEffect(
  { stat, buff }: Item["hiddenBonus"],
  profile: ConsumerStats,
): Partial<ConsumerStats> | null {
  if (stat === "health") {
    return { current_health: Math.min(profile.current_health + buff, profile.max_health) };
  }
  if (stat !== "energeia") return null;

  const { level, energeia } = gainEnergeia(
    { level: profile.level, energeia: profile.current_energeia },
    buff,
  );
  return {
    current_energeia: energeia,
    energeia_currency: profile.energeia_currency + buff,
    level,
    // Levelling up heals to full.
    ...(level > profile.level ? { current_health: profile.max_health } : {}),
  };
}
