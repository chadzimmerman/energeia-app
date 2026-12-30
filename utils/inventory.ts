import type { ImageSourcePropType } from "react-native";
import { canWear, normalizeClass, type Wearer } from "./playerIdentity";
import { energeiaReward, type RewardedProfile } from "./leveling";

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
  /** Hours a consumable's buff lasts after use, or null for an instant consumable. */
  buffHours: number | null;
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
  buff_hours?: number | null;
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
    buffHours: master.buff_hours ?? null,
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

type ConsumerStats = RewardedProfile & { current_health: number };

/** Short names for a consumable's one-time effect, as shown on its detail card. */
const CONSUMABLE_BONUS_LABELS: Record<string, string> = {
  health: "Health",
  energeia: "Energeia",
};

/**
 * The line on an item's detail card that says what its bonus does. A consumable
 * is spent once, so it reads "when used"; an equippable keeps its bonus while worn.
 */
export function bonusCaption(
  type: "consumable" | "equippable",
  stat: string,
  buff: number,
  equippedLabel: string,
  buffHours: number | null = null,
): string {
  if (type === "consumable" && buffHours !== null) {
    return `+1 XP and +1 coin per habit for ${buffHours} hours when used`;
  }
  if (type === "consumable") {
    return `+${buff} ${CONSUMABLE_BONUS_LABELS[stat] ?? stat} when used`;
  }
  return `${equippedLabel} when equipped`;
}

/** The profile fields a consumable changes, or null if it does nothing when used. */
export function consumableEffect(
  { stat, buff }: Item["hiddenBonus"],
  profile: ConsumerStats,
): Partial<ConsumerStats> | null {
  if (stat === "health") {
    return { current_health: Math.min(profile.current_health + buff, profile.max_health) };
  }
  return stat === "energeia" ? energeiaReward(profile, buff) : null;
}
