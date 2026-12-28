import { normalizeClass } from "./playerIdentity";

/**
 * The class_key a class quest line is stored under: the profile's class,
 * lowercased. Onboarding stores "Monk", "Fighter" or "Noble"; quest rows use
 * "monk", "fighter" or "noble".
 */
export function classQuestKey(playerClass: string | null | undefined): string | null {
  return normalizeClass(playerClass);
}
