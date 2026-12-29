import { useMemo } from "react";

import Colors, { Palette } from "@/constants/Colors";
import { SeasonContextValue, useSeason } from "@/contexts/SeasonContext";
import {
  Season,
  getCurrentSeason,
  getSeasonalColor,
  getSeasonalDarkAccent,
  getSeasonalDarkColor,
} from "@/utils/seasons";
import { useColorScheme } from "./useColorScheme";

export type Scheme = "light" | "dark";

export interface Theme {
  scheme: Scheme;
  colors: Palette;
  accent: string;
  accentDeep: string;
}

type Accents = { accent: string; accentDeep: string };

// Light keeps the season colours the app already uses. Dark swaps in the
// brighter pair from utils/seasons.
const ACCENTS_BY_SCHEME: Record<Scheme, (season: Season, light: Accents) => Accents> = {
  light: (_season, light) => light,
  dark: (season) => getSeasonalDarkAccent(season),
};

/**
 * The active colour tokens. The scheme follows the effective colour scheme, so the
 * Appearance setting (Appearance.setColorScheme) is honoured. Season accents come
 * from SeasonContext; without a provider or a mocked season the defaults apply.
 */
export function useTheme(): Theme {
  const scheme: Scheme = useColorScheme() === "dark" ? "dark" : "light";
  const ctx = useSeason() as Partial<SeasonContextValue>;
  const season: Season = ctx.season ?? getCurrentSeason();
  const lightAccent = ctx.seasonColor ?? getSeasonalColor(season);
  const lightAccentDeep = ctx.seasonDarkColor ?? getSeasonalDarkColor(season);

  return useMemo(() => {
    const accents = ACCENTS_BY_SCHEME[scheme](season, {
      accent: lightAccent,
      accentDeep: lightAccentDeep,
    });
    return { scheme, colors: Colors[scheme], ...accents };
  }, [scheme, season, lightAccent, lightAccentDeep]);
}

/**
 * Builds a StyleSheet from the active palette. `make` must be a module-level
 * function so the memo holds across renders; it is re-run only when the colours change.
 */
export function useThemedStyles<T>(make: (colors: Palette, scheme: Scheme) => T): T {
  const { colors, scheme } = useTheme();
  return useMemo(() => make(colors, scheme), [colors, scheme, make]);
}
