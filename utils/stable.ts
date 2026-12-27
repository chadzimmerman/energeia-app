import type { ImageSourcePropType } from "react-native";

/** Which animals the stable shows, what they cost, and how the owned ones feel. */

export interface StableAnimal {
  id: string; // item_master_id
  name: string;
  defaultPetName: string;
  customPetName: string | null; // user's rename, overrides defaultPetName
  imageSource: ImageSourcePropType;
  price: number;
  flavorText: string;
  description: string;
  isSeasonal: boolean;
  season: string | null;
  isSubscriberOnly: boolean;
  inventoryId: string | null; // null = not owned
  isEquipped: boolean;
  happiness: number;
  /** How many times the player has renamed this animal. First one is free. */
  renameCount: number;
}

export interface AnimalRow {
  id: string;
  name: string;
  default_pet_name: string | null;
  base_energeia_cost: number;
  flavor_text: string;
  description: string;
  is_permanent: boolean | null;
  season: string | null;
  is_subscriber_only: boolean | null;
}

export interface OwnedAnimalRow {
  id: string;
  item_master_id: string;
  is_equipped: boolean | null;
  pet_name: string | null;
  pet_rename_count: number | null;
  happiness: number | null;
  last_pet_tap_date: string | null;
}

const DEFAULT_HAPPINESS = 5;
const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * Happiness after the days it went without a pet.
 *
 * The first day after a tap is free, so tapping once a day never loses any. An
 * animal that has never been tapped does not decay. Dates are `YYYY-MM-DD`.
 */
export function happinessAfterDecay(
  pet: Pick<OwnedAnimalRow, "happiness" | "last_pet_tap_date">,
  today: string,
): number {
  const happiness = pet.happiness ?? DEFAULT_HAPPINESS;
  if (!pet.last_pet_tap_date) return Math.max(0, happiness);

  const elapsed = new Date(today).getTime() - new Date(pet.last_pet_tap_date).getTime();
  const missedDays = Math.max(0, Math.floor(elapsed / MS_PER_DAY) - 1);
  return Math.max(0, happiness - missedDays);
}

type Ownership = Pick<
  StableAnimal,
  "inventoryId" | "isEquipped" | "happiness" | "customPetName" | "renameCount"
>;

const NOT_OWNED: Ownership = {
  inventoryId: null,
  isEquipped: false,
  happiness: DEFAULT_HAPPINESS,
  customPetName: null,
  renameCount: 0,
};

const ownership = (row: OwnedAnimalRow): Ownership => ({
  inventoryId: row.id,
  isEquipped: row.is_equipped ?? false,
  happiness: row.happiness ?? DEFAULT_HAPPINESS,
  customPetName: row.pet_name,
  renameCount: row.pet_rename_count ?? 0,
});

/**
 * One animal as the stable shows it.
 *
 * `season` is the current season's name, "Spring". Items carry the longer
 * "Spring (Mar–May)". Out of season, a seasonal animal is for subscribers.
 */
export function toStableAnimal(
  item: AnimalRow,
  owned: OwnedAnimalRow | undefined,
  season: string,
  imageSource: ImageSourcePropType,
): StableAnimal {
  const isOutOfSeason = !item.is_permanent && !!item.season && !item.season.startsWith(season);
  return {
    id: item.id,
    name: item.name,
    defaultPetName: item.default_pet_name ?? item.name,
    imageSource,
    price: item.base_energeia_cost,
    flavorText: item.flavor_text,
    description: item.description,
    isSeasonal: !item.is_permanent,
    season: item.season,
    isSubscriberOnly: !!item.is_subscriber_only || isOutOfSeason,
    ...(owned ? ownership(owned) : NOT_OWNED),
  };
}
