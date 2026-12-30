import { Appearance } from "react-native";

export type Scheme = "light" | "dark";

const isScheme = (value: unknown): value is Scheme => value === "light" || value === "dark";

// RN stores 'unspecified' after an override is cleared, and reads of it are not
// light or dark. So the phone's own scheme is tracked here, captured before any
// override is applied, and used whenever RN reports no real scheme.
// Kept apart from utils/appearance.ts so the hook does not load AsyncStorage.
const initialScheme = Appearance.getColorScheme();
let systemScheme: Scheme = isScheme(initialScheme) ? initialScheme : "light";
let overrideActive = false;

/** Called by the Appearance setting whenever an in-app override is set or cleared. */
export function setOverrideActive(active: boolean): void {
  overrideActive = active;
}

/** The phone's own colour scheme, ignoring any in-app override. */
export function getSystemScheme(): Scheme {
  return systemScheme;
}

/** Light or dark from RN's value; anything else (e.g. 'unspecified') falls back to the phone's scheme. */
export function resolveScheme(rnScheme: string | null | undefined, system: Scheme): Scheme {
  return isScheme(rnScheme) ? rnScheme : system;
}

// While no override is active, RN reports the phone's real scheme on change.
Appearance.addChangeListener(({ colorScheme }) => {
  if (!overrideActive && isScheme(colorScheme)) systemScheme = colorScheme;
});
