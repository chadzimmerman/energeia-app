import { supabase } from "./supabase";
import { CURRENT_DATA_VERSION, runPendingMigrations } from "./migrations";
import { canWear, wearerFromProfile } from "./playerIdentity";
import {
  clampCurrentHealth,
  computeMaxHealth,
  sumEquippedBuff,
  type EquippedBuffRow,
} from "./statBonuses";

/** The database side of loading a profile: each step leaves the rows consistent. */

export interface Profile {
  id: string;
  username: string;
  current_health: number;
  /** Health earned by levelling. max_health is this plus equipped gear. */
  base_max_health: number;
  max_health: number;
  current_energeia: number;
  max_energeia: number;
  energeia_currency: number;
  level: number;
  character_image_path: string;
  player_class: string;
  group_id: string | null;
  data_version: number;
  /** When the candle buff ends, ISO time. Null or past means no buff. */
  buff_until?: string | null;
}

async function readProfile(userId: string): Promise<Profile | null> {
  const { data } = await supabase.from("profiles").select("*").eq("id", userId).single();
  return data;
}

/**
 * Creates a default row so onboarding can set class and username.
 *
 * New users start at CURRENT_DATA_VERSION so they skip historical migrations.
 */
async function createProfile(userId: string): Promise<Profile | null> {
  await supabase.from("profiles").upsert({
    id: userId,
    current_health: 100,
    base_max_health: 100,
    max_health: 100,
    current_energeia: 0,
    energeia_currency: 0,
    level: 1,
    data_version: CURRENT_DATA_VERSION,
  });
  return readProfile(userId);
}

/** The user's profile, created if missing and migrated if behind. */
export async function loadProfile(userId: string): Promise<Profile | null> {
  const profile = (await readProfile(userId)) ?? (await createProfile(userId));
  if (!profile) return null;

  // Each migration runs once per user and updates data_version when done.
  const version = profile.data_version ?? 0;
  if (version >= CURRENT_DATA_VERSION) return profile;
  await runPendingMigrations(userId, version);
  return readProfile(userId);
}

/**
 * Unequips anything that no longer matches the profile's class or gender.
 *
 * Runs on every refresh so a class or gender change is reflected immediately.
 */
export async function unequipMismatched(userId: string, profile: Profile | null): Promise<void> {
  const { data: equipped } = await supabase
    .from("user_inventory")
    .select("id, item:item_master_id(required_class, gender)")
    .eq("user_id", userId)
    .eq("is_equipped", true);

  const wearer = wearerFromProfile(profile);
  const mismatchIds = ((equipped ?? []) as any[])
    .filter((row) => !canWear(row.item?.required_class, row.item?.gender, wearer))
    .map((row) => row.id);

  if (mismatchIds.length > 0) {
    await supabase.from("user_inventory").update({ is_equipped: false }).in("id", mismatchIds);
  }
}

/**
 * Health earned by levelling alone.
 *
 * Falls back to deriving it from the effective value, NOT to 100. If
 * base_max_health.sql has not been applied yet the column reads as undefined,
 * and a fresh 100 would reset a levelled player's ceiling the first time they
 * opened the app. Working backwards from what they have makes this a no-op
 * until the migration lands. Matches index.tsx.
 */
export function baseMaxHealth(profile: Profile, equipped: EquippedBuffRow[]): number {
  return Number.isFinite(profile.base_max_health)
    ? profile.base_max_health
    : profile.max_health - sumEquippedBuff(equipped, "health");
}

/**
 * Derives max health from what is actually equipped, and stores it if it moved.
 *
 * Doing this on every load rather than nudging the stored value on equip and
 * unequip means no path can leave it wrong. unequipMismatched above is one that
 * used to.
 *
 * Call only with a loadout that was actually read. A failed query returns null,
 * which is indistinguishable from "nothing equipped", and deriving from that
 * would strip every gear bonus out of max_health, clamp current_health down to
 * match, and persist both. The clamp is not recoverable on the next successful
 * load, so a dropped connection would cost real health.
 *
 * Returns the same profile object when nothing changed.
 */
export async function syncMaxHealth(
  userId: string,
  profile: Profile,
  equipped: EquippedBuffRow[],
): Promise<Profile> {
  if (!Number.isFinite(profile.current_health)) return profile;

  const maxHealth = computeMaxHealth(baseMaxHealth(profile, equipped), equipped);
  const currentHealth = clampCurrentHealth(profile.current_health, maxHealth);
  if (maxHealth === profile.max_health && currentHealth === profile.current_health) return profile;

  const health = { max_health: maxHealth, current_health: currentHealth };
  await supabase.from("profiles").update(health).eq("id", userId);
  return { ...profile, ...health };
}
