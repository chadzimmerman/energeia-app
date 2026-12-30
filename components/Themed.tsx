/**
 * Learn more about Light and Dark modes:
 * https://docs.expo.io/guides/color-schemes/
 */

import { Text as DefaultText, View as DefaultView } from "react-native";

import Colors from "@/constants/Colors";
import { useColorScheme } from "./useColorScheme";
import { useTheme } from "./useTheme";

type ThemeProps = {
  lightColor?: string;
  darkColor?: string;
};

export type TextProps = ThemeProps & DefaultText["props"];
export type ViewProps = DefaultView["props"];

export function useThemeColor(
  props: { light?: string; dark?: string },
  colorName: keyof typeof Colors.light & keyof typeof Colors.dark,
) {
  const theme: "light" | "dark" = useColorScheme() === "dark" ? "dark" : "light";
  const colorFromProps = props[theme];

  if (colorFromProps) {
    return colorFromProps;
  } else {
    return Colors[theme][colorName];
  }
}

export function Text(props: TextProps) {
  const { style, lightColor, darkColor, ...otherProps } = props;
  const color = useThemeColor({ light: lightColor, dark: darkColor }, "text");

  return <DefaultText style={[{ color }, style]} {...otherProps} />;
}

/**
 * A plain container. It paints nothing, so it is transparent by default. A caller
 * can still pass lightColor or darkColor to paint it explicitly.
 */
export function View(props: ViewProps & ThemeProps) {
  const { style, lightColor, darkColor, ...otherProps } = props;
  const explicit = useColorScheme() === "dark" ? darkColor : lightColor;
  return (
    <DefaultView style={[explicit ? { backgroundColor: explicit } : null, style]} {...otherProps} />
  );
}

/** A full-screen root. Paints the page background. */
export function Screen(props: ViewProps) {
  const { colors } = useTheme();
  const { style, ...otherProps } = props;
  return <DefaultView style={[{ backgroundColor: colors.background }, style]} {...otherProps} />;
}

/** A raised panel. Paints the surface colour. */
export function Card(props: ViewProps) {
  const { colors } = useTheme();
  const { style, ...otherProps } = props;
  return <DefaultView style={[{ backgroundColor: colors.surface }, style]} {...otherProps} />;
}
