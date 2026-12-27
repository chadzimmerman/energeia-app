import React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import TutorialOverlay, {
  hasTutorialBeenSeen,
  markTutorialSeen,
  resetTutorial,
} from "../TutorialOverlay";

const mockNavigate = jest.fn();
const mockRouter = { navigate: mockNavigate };
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));
jest.mock("@/contexts/SeasonContext", () => ({ useSeason: () => ({ seasonColor: "#123456" }) }));
jest.mock("@expo/vector-icons/FontAwesome", () => () => null);
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const next = () => fireEvent.press(screen.getByLabelText("Next step"));

const setup = () => {
  const onDismiss = jest.fn();
  render(<TutorialOverlay visible userId="user-1" onDismiss={onDismiss} />);
  return onDismiss;
};

beforeEach(async () => {
  jest.useFakeTimers();
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

afterEach(() => jest.useRealTimers());

describe("remembering that the tutorial was seen", () => {
  it("is kept per player, and can be reset", async () => {
    await markTutorialSeen("user-1");
    await expect(hasTutorialBeenSeen("user-1")).resolves.toBe(true);
    await expect(hasTutorialBeenSeen("user-2")).resolves.toBe(false);

    await resetTutorial("user-1");
    await expect(hasTutorialBeenSeen("user-1")).resolves.toBe(false);
  });

  it("shows the tutorial again when storage cannot be read", async () => {
    jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error("disk"));
    await expect(hasTutorialBeenSeen("user-1")).resolves.toBe(false);
  });
});

describe("TutorialOverlay", () => {
  it("steps forward and back, and cannot go back from the first step", () => {
    setup();
    fireEvent.press(screen.getByLabelText("Previous step"));
    expect(screen.getByText("...!")).toBeTruthy();

    next();
    expect(screen.getByText("Oh my goodness!")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Previous step"));
    expect(screen.getByText("...!")).toBeTruthy();
  });

  it("walks through each tab once, then marks itself seen and returns home", async () => {
    const onDismiss = setup();
    while (screen.queryByLabelText("Next step")) next();
    expect(onDismiss).not.toHaveBeenCalled();

    fireEvent.press(screen.getByLabelText("Begin journey"));
    await act(async () => {});

    expect(mockNavigate.mock.calls.flat()).toEqual([
      "/(tabs)",
      "/(tabs)/calendar-tab",
      "/(tabs)/items-tab",
      "/(tabs)/settings",
      "/(tabs)",
    ]);
    expect(onDismiss).toHaveBeenCalledTimes(1);
    await expect(hasTutorialBeenSeen("user-1")).resolves.toBe(true);
  });
});
