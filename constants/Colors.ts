/**
 * Colour tokens for both schemes. Light values reproduce the colours the app
 * already paints today; dark values are the midnight indigo palette.
 *
 * `light` and `dark` must keep identical keys (a test pins this). Season accents
 * are not here: they live in utils/seasons.ts and are combined by components/useTheme.ts.
 */
export type Palette = {
  background: string;
  surface: string;
  surfaceRaised: string;
  input: string;
  tabBar: string;
  onAccent: string;
  border: string;
  borderStrong: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  tabInactive: string;
  success: string;
  danger: string;
  warning: string;
  gold: string;
  tint: string;
  tabIconDefault: string;
  tabIconSelected: string;
};

const light: Palette = {
  background: "#fff",
  surface: "#fff",
  surfaceRaised: "#fff",
  input: "#fff",
  tabBar: "#fff",
  onAccent: "#fff",
  border: "#E5E5E5",
  borderStrong: "#CCCCCC",
  text: "#000",
  textMuted: "#666666",
  textSubtle: "#999999",
  tabInactive: "#CCCCCC",
  success: "#4CAF50",
  danger: "#E85A4F",
  warning: "#F4D35E",
  gold: "#FFD700",
  tint: "#2f95dc",
  tabIconDefault: "#CCCCCC",
  tabIconSelected: "#2f95dc",
};

const dark: Palette = {
  background: "#161A2B",
  surface: "#20263B",
  surfaceRaised: "#2B3350",
  input: "#111524",
  tabBar: "#111524",
  onAccent: "#111524",
  border: "#39425F",
  borderStrong: "#6F7AA6",
  text: "#ECEAF4",
  textMuted: "#A9B0CC",
  textSubtle: "#8089AB",
  tabInactive: "#8089AB",
  success: "#6FD08C",
  danger: "#FF8A80",
  warning: "#F4C95D",
  gold: "#FFD166",
  tint: "#7CC0E3",
  tabIconDefault: "#8089AB",
  tabIconSelected: "#7CC0E3",
};

export default { light, dark };
