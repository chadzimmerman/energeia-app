/**
 * Who the player is, for deciding what they may wear.
 *
 * The profile stores no gender column. It is the last segment of
 * character_image_path ("fighter_male"), so everything that needs it reads it
 * through here rather than splitting the string again.
 */

export type Gender = "male" | "female";

/** Anything that does not end in "_female" reads as male, including no path. */
export function genderFromCharacterPath(path: string | null | undefined): Gender {
  return path?.split("_").pop() === "female" ? "female" : "male";
}

/** Classes are stored capitalised on profiles and lowercase on items. */
export function normalizeClass(playerClass: string | null | undefined): string | null {
  return playerClass?.toLowerCase() ?? null;
}

export interface Wearer {
  playerClass: string | null;
  gender: Gender;
}

export function wearerFromProfile(
  profile:
    { player_class?: string | null; character_image_path?: string | null } | null | undefined,
): Wearer {
  return {
    playerClass: normalizeClass(profile?.player_class),
    gender: genderFromCharacterPath(profile?.character_image_path),
  };
}

/**
 * Whether an item's class and gender limits let this player wear it.
 *
 * A player with no class yet is not held to a class limit: they are between
 * characters, and the next choice may well match.
 */
export function canWear(
  requiredClass: string | null | undefined,
  requiredGender: string | null | undefined,
  wearer: Wearer,
): boolean {
  if (requiredClass && wearer.playerClass && requiredClass !== wearer.playerClass) return false;
  return !requiredGender || requiredGender === wearer.gender;
}

/** Names who an item is for, as in "Only a Nun can equip this item." */
export function wearerTitle(requiredClass: string | null, requiredGender: string | null): string {
  const cls = normalizeClass(requiredClass);
  if (!cls) return "this class";
  if (cls === "monk" && requiredGender === "female") return "Nun";
  return cls.charAt(0).toUpperCase() + cls.slice(1);
}
