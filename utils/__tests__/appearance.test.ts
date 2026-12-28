import AsyncStorage from "@react-native-async-storage/async-storage";
import { Appearance } from "react-native";
import {
  APPEARANCE_STORAGE_KEY,
  applyStoredAppearance,
  colorSchemeForChoice,
  loadAppearanceChoice,
  parseAppearanceChoice,
  setAppearanceChoice,
} from "../appearance";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

describe("parseAppearanceChoice", () => {
  it.each([
    ["light", "light"],
    ["dark", "dark"],
    ["system", "system"],
  ])("keeps the stored %s", (raw, expected) => {
    expect(parseAppearanceChoice(raw)).toBe(expected);
  });

  it.each([null, undefined, "", "midnight", "DARK"])("falls back to system for %p", (raw) => {
    expect(parseAppearanceChoice(raw)).toBe("system");
  });
});

describe("colorSchemeForChoice", () => {
  it("maps each choice to the Appearance argument", () => {
    expect(colorSchemeForChoice("system")).toBe("unspecified");
    expect(colorSchemeForChoice("light")).toBe("light");
    expect(colorSchemeForChoice("dark")).toBe("dark");
  });
});

describe("storage", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.restoreAllMocks();
  });

  it("loads System when nothing is saved", async () => {
    expect(await loadAppearanceChoice()).toBe("system");
  });

  it("loads the saved choice", async () => {
    await AsyncStorage.setItem(APPEARANCE_STORAGE_KEY, "dark");
    expect(await loadAppearanceChoice()).toBe("dark");
  });

  it("treats a failed read as no choice", async () => {
    jest.spyOn(AsyncStorage, "getItem").mockRejectedValueOnce(new Error("disk"));
    expect(await loadAppearanceChoice()).toBe("system");
  });

  it("saves the choice and applies it to the app", async () => {
    const set = jest.spyOn(Appearance, "setColorScheme").mockImplementation(() => undefined);
    await setAppearanceChoice("light");
    expect(set).toHaveBeenCalledWith("light");
    expect(await AsyncStorage.getItem(APPEARANCE_STORAGE_KEY)).toBe("light");
  });

  it("applies the saved choice on start", async () => {
    await AsyncStorage.setItem(APPEARANCE_STORAGE_KEY, "system");
    const set = jest.spyOn(Appearance, "setColorScheme").mockImplementation(() => undefined);
    await applyStoredAppearance();
    expect(set).toHaveBeenCalledWith("unspecified");
  });
});
