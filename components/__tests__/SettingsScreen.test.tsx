import React from "react";
import { Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import SettingsTabScreen from "@/app/(tabs)/settings";
import { hasTutorialBeenSeen, markTutorialSeen } from "@/components/TutorialOverlay";
import { supabase } from "@/utils/supabase";
import { installSupabaseMock, setSession, setTable } from "@/test/supabaseMock";

jest.mock("expo-router", () => ({
  useRouter: () => ({ navigate: jest.fn() }),
  useFocusEffect: (effect: () => void) => jest.requireActual("react").useEffect(effect, [effect]),
}));
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock("@/contexts/SeasonContext", () => ({
  useSeason: () => ({ season: "summer", seasonColor: "#123456" }),
}));
jest.mock("@/contexts/ProfileContext", () => ({
  useProfile: () => ({ equippedCharacterSet: null, equippedOverlays: [] }),
}));
jest.mock("@expo/vector-icons/FontAwesome", () => () => null);
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

/** Presses a row, then the destructive button of the alert it opens. */
const confirm = async (label: string) => {
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  fireEvent.press(screen.getByText(label));
  const button = alert.mock.lastCall?.[2]?.find(({ style }) => style === "destructive");
  await act(async () => button?.onPress?.());
};

beforeEach(async () => {
  installSupabaseMock();
  setSession("user-1");
  setTable("profiles", [{ username: "Ann", handle: "ann", level: 1, player_class: "monk" }]);
  await AsyncStorage.clear();
  await markTutorialSeen("user-1");
  render(<SettingsTabScreen />);
  await screen.findByText("Delete Account");
});

describe("deleting the account", () => {
  it("leaves nothing about the player on the device", async () => {
    supabase.rpc = jest.fn(async () => ({ error: null })) as never;
    await confirm("Delete Account");
    expect(supabase.auth.signOut).toHaveBeenCalled();
    await expect(AsyncStorage.getAllKeys()).resolves.toEqual([]);
  });

  it("signs out locally, so the session goes even when the server cannot be reached", async () => {
    supabase.rpc = jest.fn(async () => ({ error: null })) as never;
    await AsyncStorage.setItem("sb-session", "token");
    supabase.auth.signOut = jest.fn(async ({ scope }: { scope?: string } = {}) => {
      if (scope === "local") await AsyncStorage.removeItem("sb-session");
      return { error: scope === "local" ? null : new Error("network down") };
    }) as never;
    await confirm("Delete Account");
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    await expect(AsyncStorage.getItem("sb-session")).resolves.toBeNull();
  });

  it("changes nothing on the device when the deletion fails", async () => {
    supabase.rpc = jest.fn(async () => ({ error: new Error("offline") })) as never;
    await confirm("Delete Account");
    expect(supabase.auth.signOut).not.toHaveBeenCalled();
    await expect(hasTutorialBeenSeen("user-1")).resolves.toBe(true);
  });
});

it("remembers the tutorial after logging out, so it does not replay", async () => {
  await confirm("Logout");
  expect(supabase.auth.signOut).toHaveBeenCalled();
  await expect(hasTutorialBeenSeen("user-1")).resolves.toBe(true);
});

it("has no Restore Purchases row in v1 (no in-app purchases yet)", async () => {
  expect(screen.queryByText("Restore Purchases")).toBeNull();
  expect(screen.getByText("Subscription")).toBeTruthy();
});
