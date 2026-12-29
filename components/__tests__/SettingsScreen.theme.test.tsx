import React from "react";
import { StyleSheet } from "react-native";
import { render, screen, waitFor } from "@testing-library/react-native";
import SettingsTabScreen from "@/app/(tabs)/settings";
import Colors from "@/constants/Colors";
import { useColorScheme } from "@/components/useColorScheme";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { installSupabaseMock, setSession, setTable } from "@/test/supabaseMock";

jest.mock("expo-router", () => ({
  useRouter: () => ({ navigate: jest.fn() }),
  useFocusEffect: (effect: () => void) => jest.requireActual("react").useEffect(effect, [effect]),
}));
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock("@/components/useColorScheme", () => ({ useColorScheme: jest.fn(() => "light") }));
jest.mock("@/contexts/SeasonContext", () => ({
  useSeason: () => ({ season: "summer", seasonColor: "#123456", seasonDarkColor: "#234567" }),
}));
jest.mock("@/contexts/ProfileContext", () => ({
  useProfile: () => ({ equippedCharacterSet: null, equippedOverlays: [] }),
}));
jest.mock("@expo/vector-icons/FontAwesome", () => () => null);
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const mockedScheme = useColorScheme as jest.Mock;
const flatten = (style: unknown) => StyleSheet.flatten(style as never) as Record<string, unknown>;

/** The background of the row a label sits in: the nearest ancestor that paints one. */
const rowBackground = (label: string) => {
  let node: unknown = screen.getByText(label);
  while (node && typeof node === "object") {
    const current = node as { props?: { style?: unknown }; parent?: unknown };
    const bg = current.props?.style ? flatten(current.props.style).backgroundColor : undefined;
    if (bg !== undefined) return bg;
    node = current.parent;
  }
  return undefined;
};

beforeEach(async () => {
  installSupabaseMock();
  setSession("user-1");
  setTable("profiles", [{ username: "Ann", handle: "ann", level: 1, player_class: "monk" }]);
  await AsyncStorage.clear();
  mockedScheme.mockReturnValue("light");
});

describe("settings body follows the colour scheme at runtime", () => {
  it("repaints the rows when the scheme toggles dark, light, dark", async () => {
    const view = render(<SettingsTabScreen />);
    await screen.findByText("Delete Account");
    expect(rowBackground("Username")).toBe(Colors.light.surface);

    mockedScheme.mockReturnValue("dark");
    view.rerender(<SettingsTabScreen />);
    await waitFor(() => expect(rowBackground("Username")).toBe(Colors.dark.surface));

    mockedScheme.mockReturnValue("light");
    view.rerender(<SettingsTabScreen />);
    await waitFor(() => expect(rowBackground("Username")).toBe(Colors.light.surface));

    mockedScheme.mockReturnValue("dark");
    view.rerender(<SettingsTabScreen />);
    await waitFor(() => expect(rowBackground("Username")).toBe(Colors.dark.surface));
    expect(rowBackground("Delete Account")).toBe(Colors.dark.surface);
  });
});
