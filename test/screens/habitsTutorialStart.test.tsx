import React from "react";
import { act, render } from "@testing-library/react-native";
import HabitScreen from "@/app/(tabs)/index";
import { hasTutorialBeenSeen } from "@/components/TutorialOverlay";
import { installSupabaseMock, setSession, setTable } from "@/test/supabaseMock";

jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});

// The screen's children are heavy; they are not what this test is about.
jest.mock("@/components/CharacterStats", () => () => null);
jest.mock("@/components/HabitList", () => () => null);
jest.mock("@/app/HabitEditModal", () => () => null);
jest.mock("@/app/DeathModal", () => () => null);
jest.mock("@/components/Themed", () => {
  const { createElement } = jest.requireActual("react");
  const { View } = jest.requireActual("react-native");
  return {
    Screen: ({ children, style }: { children?: unknown; style?: unknown }) =>
      createElement(View, { style }, children),
  };
});
jest.mock("@/components/useTheme", () => ({
  useTheme: () => ({ scheme: "light", colors: { textMuted: "#000" } }),
}));
jest.mock("@/contexts/SeasonContext", () => ({
  useSeason: () => ({ seasonBackground: null }),
}));
jest.mock("@/utils/questEvents", () => ({ takeBossAttack: jest.fn(async () => {}) }));
jest.mock("@/utils/scoreHabit", () => ({ scoreHabit: jest.fn() }));
jest.mock("@/utils/grantAchievement", () => ({ grantAchievement: jest.fn() }));
jest.mock("@/utils/resolveCharacterImage", () => ({ resolveCharacterImage: () => null }));

jest.mock("@/components/TutorialOverlay", () => ({
  hasTutorialBeenSeen: jest.fn(),
}));

const mockStart = jest.fn();
jest.mock("@/contexts/TutorialContext", () => ({
  useTutorial: () => ({ isVisible: false, start: mockStart }),
}));

// The profile object is swapped between renders, the way a refreshProfile() does.
let mockProfile: Record<string, unknown> | null = null;
jest.mock("@/contexts/ProfileContext", () => ({
  useProfile: () => ({
    profile: mockProfile,
    equippedCharacterSet: null,
    equippedOverlays: [],
    animalCompanion: null,
    petName: null,
    petTappedToday: false,
    handlePetTap: jest.fn(),
    wallItems: [],
    floorItems: [],
    handItems: [],
    characterBgColors: {},
    refreshProfile: jest.fn(async () => {}),
  }),
}));

const hasSeen = hasTutorialBeenSeen as jest.Mock;

const makeProfile = () => ({
  id: "user-1",
  level: 1,
  current_health: 50,
  max_health: 100,
  current_energeia: 0,
  energeia_currency: 10,
  player_class: "Monk",
  character_image_path: "monk_male",
});

beforeEach(() => {
  jest.clearAllMocks();
  installSupabaseMock();
  setSession("user-1");
  setTable("user_habits", []);
  mockProfile = makeProfile();
  hasSeen.mockResolvedValue(false);
});

it("starts the tutorial once for an unseen user with a player class", async () => {
  render(<HabitScreen />);
  await act(async () => {});

  expect(mockStart).toHaveBeenCalledTimes(1);
  expect(mockStart).toHaveBeenCalledWith({ userId: "user-1", playerClass: "Monk" });
});

it("does not restart the tutorial when the profile object is replaced for the same user", async () => {
  const screen = render(<HabitScreen />);
  await act(async () => {});
  expect(mockStart).toHaveBeenCalledTimes(1);

  // Calendar tab calls refreshProfile(): same user, new profile object.
  mockProfile = makeProfile();
  screen.rerender(<HabitScreen />);
  await act(async () => {});

  expect(mockStart).toHaveBeenCalledTimes(1);
});

it("never starts the tutorial for a user who has already seen it", async () => {
  hasSeen.mockResolvedValue(true);

  render(<HabitScreen />);
  await act(async () => {});

  expect(mockStart).not.toHaveBeenCalled();
});

it("never starts the tutorial when the profile has no player class", async () => {
  mockProfile = { ...makeProfile(), player_class: null };

  render(<HabitScreen />);
  await act(async () => {});

  expect(hasSeen).not.toHaveBeenCalled();
  expect(mockStart).not.toHaveBeenCalled();
});
