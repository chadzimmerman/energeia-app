import AsyncStorage from "@react-native-async-storage/async-storage";
import { Appearance } from "react-native";
import { setOverrideActive } from "./colorScheme";

export const APPEARANCE_CHOICES = ["system", "light", "dark"] as const;
export type AppearanceChoice = (typeof APPEARANCE_CHOICES)[number];

export const APPEARANCE_STORAGE_KEY = "energeia.appearance";

/** Turns a stored value back into a choice. Anything unknown falls back to System. */
export function parseAppearanceChoice(raw: string | null | undefined): AppearanceChoice {
  return (APPEARANCE_CHOICES as readonly string[]).includes(raw ?? "")
    ? (raw as AppearanceChoice)
    : "system";
}

type SchemeArg = "light" | "dark" | "unspecified";

/** The argument for Appearance.setColorScheme for a given choice. */
export function colorSchemeForChoice(choice: AppearanceChoice): SchemeArg {
  switch (choice) {
    case "light":
      return "light";
    case "dark":
      return "dark";
    default:
      return "unspecified"; // System: hands control back to the phone
  }
}

/** Reads the saved choice. A read failure counts as no choice saved. */
export async function loadAppearanceChoice(): Promise<AppearanceChoice> {
  try {
    return parseAppearanceChoice(await AsyncStorage.getItem(APPEARANCE_STORAGE_KEY));
  } catch {
    return "system";
  }
}

function applyChoice(choice: AppearanceChoice): void {
  setOverrideActive(choice !== "system");
  Appearance.setColorScheme(colorSchemeForChoice(choice));
}

/** Saves the choice and applies it to the whole app at once. */
export async function setAppearanceChoice(choice: AppearanceChoice): Promise<void> {
  applyChoice(choice);
  await AsyncStorage.setItem(APPEARANCE_STORAGE_KEY, choice);
}

/**
 * Applies the saved choice on app start. System sets nothing: a fresh process has
 * no override, and setting 'unspecified' would leave RN reporting a non-scheme.
 */
export async function applyStoredAppearance(): Promise<void> {
  const choice = await loadAppearanceChoice();
  if (choice !== "system") applyChoice(choice);
}
