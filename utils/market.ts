import type { ImageSourcePropType } from "react-native";
import { resolveCharacterSetImage, resolveItemImage } from "./resolveItemImage";
import type { Season } from "./seasons";

/**
 * What the market offers a player, and what is locked and why.
 *
 * Pure: the screen reads the rows, and everything about sorting them into
 * sections and locking stages is decided here.
 */

export const SEASON_LABELS: Record<Season, string> = {
  winter: "Winter (Dec–Feb)",
  spring: "Spring (Mar–May)",
  summer: "Summer (Jun–Aug)",
  autumn: "Autumn (Sep–Nov)",
};

/** Level at which the class-reset scroll appears for players without a subscription. */
export const SCROLL_LEVEL = 100;
const SCROLL_IMAGE = "scroll-of-undoing";

/** An items_master row, as `select("*")` returns it. */
export interface ItemRow {
  id: string;
  name: string;
  image_path: string | null;
  base_energeia_cost: number;
  type: "consumable" | "equippable";
  display_slot: string | null;
  flavor_text: string | null;
  description: string | null;
  season: string | null;
  hidden_stat_type: "energeia" | "defense" | "health" | "currency";
  hidden_buff_value: number;
  is_unique?: boolean | null;
  is_subscriber_only?: boolean | null;
  set_group: string | null;
  stage_order: number | null;
  prerequisite_set_group: string | null;
  buff_hours?: number | null;
}

export interface MarketItem {
  id: string;
  name: string;
  imageSource: ImageSourcePropType;
  price: number;
  isLocked: boolean;
  lockedReason: string | null;
  isSubscriberOnly: boolean;
  type: "consumable" | "equippable";
  display_slot: string | null;
  image_path: string | null;
  flavorText: string;
  description: string;
  season: string | null;
  hiddenBonus: {
    stat: "energeia" | "defense" | "health" | "currency";
    buff: number;
  };
  set_group: string | null;
  stage_order: number | null;
  prerequisite_set_group: string | null;
  buffHours: number | null;
}

export interface CharacterSetGroup {
  setGroup: string;
  isBaseClass: boolean;
  season: string | null;
  items: MarketItem[];
}

interface Lock {
  isLocked: boolean;
  lockedReason: string | null;
}

const UNLOCKED: Lock = { isLocked: false, lockedReason: null };
const lockedBecause = (lockedReason: string): Lock => ({ isLocked: true, lockedReason });

/**
 * The player's class, safe to interpolate into a PostgREST `.or()` filter.
 *
 * It comes from a profile row the user can write. A comma or a dot in the value
 * would be read as filter syntax and change which rows come back, so anything
 * outside a-z is dropped rather than escaped.
 */
export function classForFilter(playerClass: string | null | undefined): string | null {
  return playerClass?.toLowerCase().replace(/[^a-z]/g, "") || null;
}

// ── Stages ────────────────────────────────────────────────────────────────────

interface StageRow {
  set_group?: string | null;
  stage_order?: number | null;
}

/** Highest stage in each set group. Rows without a group or a stage are skipped. */
export function maxStageByGroup(rows: (StageRow | null | undefined)[]): Record<string, number> {
  const highest: Record<string, number> = {};
  for (const row of rows) {
    if (!row?.set_group || !row.stage_order) continue;
    highest[row.set_group] = Math.max(highest[row.set_group] ?? 0, row.stage_order);
  }
  return highest;
}

/** Every "group:stage" the player owns, for checking the stage before one is held. */
export function ownedStageKeys(rows: (StageRow | null | undefined)[]): Set<string> {
  return new Set(
    rows.filter((row) => row?.set_group).map((row) => `${row?.set_group}:${row?.stage_order}`),
  );
}

/** The set groups that must be finished before some other set opens. */
export function prerequisiteGroups(rows: ItemRow[]): string[] {
  const groups = rows.map((row) => row.prerequisite_set_group);
  return [...new Set(groups.filter((group): group is string => !!group))];
}

export interface StageProgress {
  ownedKeys: Set<string>;
  maxOwned: Record<string, number>;
  /** Highest stage that exists in each prerequisite group. */
  prerequisiteMax: Record<string, number>;
}

/** A stage needs the one before it, and a set may need another set finished. */
export function stageLock(item: ItemRow, progress: StageProgress): Lock {
  const previous = (item.stage_order ?? 0) - 1;
  if (previous >= 1 && !progress.ownedKeys.has(`${item.set_group}:${previous}`)) {
    return lockedBecause(`Purchase Stage ${previous} first`);
  }

  const prerequisite = item.prerequisite_set_group;
  if (!prerequisite) return UNLOCKED;

  const total = progress.prerequisiteMax[prerequisite] ?? 0;
  const owned = progress.maxOwned[prerequisite] ?? 0;
  return owned < total
    ? lockedBecause(`Complete the base class progression first (stage ${owned}/${total})`)
    : UNLOCKED;
}

// ── Rows to items ─────────────────────────────────────────────────────────────

function toMarketItem(row: ItemRow, imageSource: ImageSourcePropType, lock: Lock): MarketItem {
  return {
    id: row.id,
    name: row.name,
    imageSource,
    price: row.base_energeia_cost,
    ...lock,
    isSubscriberOnly: row.is_subscriber_only ?? false,
    type: row.type,
    display_slot: row.display_slot,
    image_path: row.image_path,
    flavorText: row.flavor_text ?? "",
    description: row.description ?? "",
    season: row.season,
    hiddenBonus: { stat: row.hidden_stat_type, buff: row.hidden_buff_value },
    set_group: row.set_group,
    stage_order: row.stage_order,
    prerequisite_set_group: row.prerequisite_set_group,
    buffHours: row.buff_hours ?? null,
  };
}

export interface ItemSections {
  seasonal: MarketItem[];
  regular: MarketItem[];
  subscriber: MarketItem[];
}

/** Sorts everything that is not a character set into the market's three sections. */
export function sectionItems(
  rows: ItemRow[],
  player: { ownedIds: string[]; level: number },
  season: Season,
): ItemSections {
  const seasonLabel = SEASON_LABELS[season];
  const isOffered = (row: ItemRow) =>
    !(row.is_unique && player.ownedIds.includes(row.id)) &&
    !(row.image_path === SCROLL_IMAGE && player.level < SCROLL_LEVEL) &&
    // Room backgrounds are built but not on sale yet.
    row.display_slot !== "character_background";

  const items = rows
    .filter(isOffered)
    .map((row) => toMarketItem(row, resolveItemImage(row.image_path), UNLOCKED));

  const open = items.filter((item) => !item.isSubscriberOnly);
  return {
    seasonal: open.filter((item) => item.season === seasonLabel),
    regular: open.filter((item) => !item.season),
    subscriber: items
      .filter((item) => item.isSubscriberOnly || (!!item.season && item.season !== seasonLabel))
      .map((item) => ({ ...item, isSubscriberOnly: true })),
  };
}

export interface CharacterSetSections {
  seasonal: CharacterSetGroup[];
  base: CharacterSetGroup[];
  subscriber: CharacterSetGroup[];
}

function groupBySet(items: MarketItem[]): CharacterSetGroup[] {
  const groups = new Map<string, CharacterSetGroup>();
  for (const item of items) {
    if (!item.set_group) continue;
    const group = groups.get(item.set_group) ?? {
      setGroup: item.set_group,
      isBaseClass: item.set_group.includes("-base"),
      season: item.season,
      items: [],
    };
    group.items.push(item);
    groups.set(item.set_group, group);
  }
  return [...groups.values()];
}

// character_sets.sql stores "spring" where the market labels say "Spring (Mar–May)".
const seasonKey = (season: string | null) => season?.toLowerCase().split(" ")[0];

const subscribersOnly = (group: CharacterSetGroup): CharacterSetGroup => ({
  ...group,
  items: group.items.map((item) => ({
    ...item,
    ...lockedBecause("Subscribers only"),
    isSubscriberOnly: true,
  })),
});

/** Groups character sets into sections, hiding every stage already surpassed. */
export function sectionCharacterSets(
  rows: ItemRow[],
  progress: StageProgress,
  season: Season,
): CharacterSetSections {
  const items = rows
    .filter((row) => (row.stage_order ?? 0) > (progress.maxOwned[row.set_group ?? ""] ?? 0))
    .map((row) =>
      toMarketItem(
        row,
        resolveCharacterSetImage(row.image_path) ?? resolveItemImage(row.image_path),
        stageLock(row, progress),
      ),
    );

  const groups = groupBySet(items);
  const classGroups = groups.filter((group) => !group.isBaseClass);
  return {
    base: groups.filter((group) => group.isBaseClass),
    seasonal: classGroups.filter((group) => seasonKey(group.season) === season),
    subscriber: classGroups
      .filter((group) => seasonKey(group.season) !== season)
      .map(subscribersOnly),
  };
}
