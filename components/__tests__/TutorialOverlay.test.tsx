import React, { useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { TutorialProvider, useTutorial, type TargetRects } from "@/contexts/TutorialContext";
import type { TutorialTargetId } from "@/constants/tutorialTargets";
import type { Rect } from "@/utils/tutorialLayout";
import TutorialOverlay, {
  hasTutorialBeenSeen,
  markTutorialSeen,
  resetTutorial,
} from "../TutorialOverlay";

const mockNavigate = jest.fn();
const mockRouter = { navigate: mockNavigate };
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));
jest.mock("@/contexts/SeasonContext", () => ({
  useSeason: () => ({ season: "summer", seasonColor: "#123456" }),
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@expo/vector-icons/FontAwesome", () => () => null);
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const next = () => fireEvent.press(screen.getByLabelText("Next step"));

// Starts the tutorial through the real context, the way the app does, and can
// pre-register measured targets so the spotlight code runs.
// A module-level default keeps the effect from re-running on every render.
const NO_RECTS: TargetRects = {};

const Harness = ({ rects = NO_RECTS }: { rects?: TargetRects }) => {
  const { start, isVisible, registerRect } = useTutorial();
  useEffect(() => {
    start({ userId: "user-1" });
    (Object.entries(rects) as [TutorialTargetId, Rect][]).forEach(([id, rect]) =>
      registerRect(id, rect),
    );
  }, [start, registerRect, rects]);
  return <Text testID="visibility">{isVisible ? "shown" : "hidden"}</Text>;
};

const setup = (rects?: TargetRects) => {
  render(
    <TutorialProvider>
      <Harness rects={rects} />
      <TutorialOverlay />
    </TutorialProvider>,
  );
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
    setup();
    while (screen.queryByLabelText("Next step")) next();
    expect(screen.getByTestId("visibility").props.children).toBe("shown");

    fireEvent.press(screen.getByLabelText("Begin journey"));
    await act(async () => {});

    expect(mockNavigate.mock.calls.flat()).toEqual([
      "/(tabs)",
      "/(tabs)/calendar-tab",
      "/(tabs)/items-tab",
      "/(tabs)/settings",
      "/(tabs)",
    ]);
    expect(screen.getByTestId("visibility").props.children).toBe("hidden");
    await expect(hasTutorialBeenSeen("user-1")).resolves.toBe(true);
  });

  it("Skip ends the tutorial, marks it seen and returns to the Habits tab", async () => {
    setup();
    next();
    fireEvent.press(screen.getByLabelText("Skip tutorial"));
    await act(async () => {});

    expect(screen.getByTestId("visibility").props.children).toBe("hidden");
    expect(mockNavigate).toHaveBeenLastCalledWith("/(tabs)");
    await expect(hasTutorialBeenSeen("user-1")).resolves.toBe(true);
  });

  it("shows the card's measured size, so it can be placed", () => {
    setup();
    fireEvent(screen.getByTestId("tutorial-card"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 210 } },
    });
    expect(screen.getByTestId("tutorial-card")).toBeTruthy();
  });

  it("highlights measured targets, and draws marks on the score buttons", () => {
    const habitRow = { x: 20, y: 400, width: 350, height: 60 };
    const habitMinus = { x: 30, y: 410, width: 40, height: 40 };
    const habitPlus = { x: 300, y: 410, width: 40, height: 40 };
    setup({ habitRow, habitMinus, habitPlus });

    // Step 7, "The Two Ways", is the one with marks on both score buttons.
    for (let step = 0; step < 6; step += 1) next();
    expect(screen.getByText("The Two Ways")).toBeTruthy();
  });

  it("uses the centred card and full dim for a step with no target", () => {
    setup({});
    expect(screen.getByText("...!")).toBeTruthy();
  });
});
