import AsyncStorage from "@react-native-async-storage/async-storage";
import { resolveScheme } from "../colorScheme";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

type Listener = (event: { colorScheme: unknown }) => void;

/**
 * Loads fresh copies of colorScheme and appearance with a fake phone, so the
 * start-up capture and the change listener run for real, sharing one state.
 */
function loadWithPhone(initial: unknown) {
  let listener: Listener | undefined;
  const setColorScheme = jest.fn();
  let scheme!: typeof import("../colorScheme");
  let appearance!: typeof import("../appearance");
  jest.isolateModules(() => {
    jest.doMock("react-native", () => ({
      Appearance: {
        getColorScheme: () => initial,
        addChangeListener: (fn: Listener) => {
          listener = fn;
          return { remove: jest.fn() };
        },
        setColorScheme,
      },
    }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    scheme = require("../colorScheme");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    appearance = require("../appearance");
  });
  jest.dontMock("react-native");
  return {
    scheme,
    appearance,
    setColorScheme,
    emit: (colorScheme: unknown) => listener?.({ colorScheme }),
  };
}

describe("resolveScheme", () => {
  it("keeps an explicit light or dark from RN", () => {
    expect(resolveScheme("dark", "light")).toBe("dark");
    expect(resolveScheme("light", "dark")).toBe("light");
  });

  it.each(["unspecified", null, undefined])("falls back to the phone's scheme for %p", (raw) => {
    expect(resolveScheme(raw, "dark")).toBe("dark");
    expect(resolveScheme(raw, "light")).toBe("light");
  });
});

describe("system scheme tracking", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it("starts from the phone's scheme when it is dark", () => {
    expect(loadWithPhone("dark").scheme.getSystemScheme()).toBe("dark");
  });

  it("defaults to light when the phone reports no scheme", () => {
    expect(loadWithPhone("unspecified").scheme.getSystemScheme()).toBe("light");
    expect(loadWithPhone(null).scheme.getSystemScheme()).toBe("light");
  });

  it("follows the phone while no override is active", () => {
    const { scheme, emit } = loadWithPhone("light");
    emit("dark");
    expect(scheme.getSystemScheme()).toBe("dark");
    emit("unspecified");
    expect(scheme.getSystemScheme()).toBe("dark");
  });

  it("ignores phone changes while an override is active", async () => {
    const { scheme, appearance, emit } = loadWithPhone("light");
    await appearance.setAppearanceChoice("light");
    emit("dark");
    expect(scheme.getSystemScheme()).toBe("light");
  });

  it("follows the phone again once System is chosen", async () => {
    const { scheme, appearance, emit } = loadWithPhone("light");
    await appearance.setAppearanceChoice("dark");
    await appearance.setAppearanceChoice("system");
    emit("dark");
    expect(scheme.getSystemScheme()).toBe("dark");
  });

  it("keeps tracking the phone after a saved Dark choice is applied at start", async () => {
    await AsyncStorage.setItem("energeia.appearance", "dark");
    const { scheme, appearance, setColorScheme, emit } = loadWithPhone("light");
    await appearance.applyStoredAppearance();
    expect(setColorScheme).toHaveBeenCalledWith("dark");
    emit("dark");
    expect(scheme.getSystemScheme()).toBe("light");
  });
});
