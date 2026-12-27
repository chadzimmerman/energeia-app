import React from "react";
import { Alert, TextInput } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import HabitEditModal from "@/app/HabitEditModal";
import DailyLogModal from "@/app/calendar-modal";
import NewHabitScreen from "@/app/modal";
import OnboardingScreen from "@/app/onboarding";
import AboutScreen from "@/app/(tabs)/settings/about";
import MonasteryScreen from "@/app/(tabs)/settings/monastery";
import UsernameScreen from "@/app/(tabs)/settings/username";
import { installSupabaseMock, setSession, setTable, writesTo } from "@/test/supabaseMock";

jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  const router = { back: jest.fn(), push: jest.fn(), replace: jest.fn() };
  return {
    router,
    useRouter: () => router,
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
    Stack: { Screen: () => null },
  };
});

jest.mock("@/contexts/SeasonContext", () => ({
  useSeason: () => ({ seasonColor: "#123456", seasonDarkColor: "#012345" }),
}));

const RLO = "\u202E";
const ZERO_WIDTH_SPACE = "\u200B";

let alert: jest.SpyInstance;

beforeEach(() => {
  installSupabaseMock();
  setSession("user-1");
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

afterEach(() => alert.mockRestore());

describe("free text inputs", () => {
  const expectEveryInputCapped = () => {
    const inputs = screen.UNSAFE_getAllByType(TextInput);
    expect(inputs.length).toBeGreaterThan(0);
    for (const input of inputs) expect(input.props.maxLength).toBeGreaterThan(0);
  };

  it("caps the title and notes of a new habit", () => {
    render(<NewHabitScreen />);
    expectEveryInputCapped();
  });

  it("caps the title of an edited habit", () => {
    const habit = {
      id: "habit-1",
      title: "Pray",
      is_positive: true,
      is_negative: false,
      streak_level: 1,
      difficulty: 1,
      reset_frequency: "Daily",
    };
    render(
      <HabitEditModal isVisible habitToEdit={habit} onClose={() => {}} onHabitChange={() => {}} />,
    );
    expectEveryInputCapped();
  });

  it("caps a daily reflection", () => {
    render(
      <DailyLogModal
        isVisible
        onClose={() => {}}
        date={new Date(2026, 0, 1)}
        initialStatus="green"
        habitTitle="Pray"
        onSave={() => {}}
      />,
    );
    expectEveryInputCapped();
  });

  it("caps feedback", () => {
    render(<AboutScreen />);
    fireEvent.press(screen.getByText("Report a Bug"));
    expectEveryInputCapped();
  });
});

describe("choosing a name", () => {
  const onboardAs = async (name: string) => {
    render(<OnboardingScreen />);
    fireEvent.press(screen.getByText("Monk"));
    fireEvent.changeText(screen.getByPlaceholderText("Enter your name..."), name);
    await act(async () => fireEvent.press(screen.getByText(/begin/i)));
  };

  const renameTo = async (name: string) => {
    setTable("profiles", [{ username: "Anthony" }]);
    render(<UsernameScreen />);
    fireEvent.changeText(await screen.findByPlaceholderText("Enter new username"), name);
    await act(async () => fireEvent.press(screen.getByText(/save/i)));
  };

  it.each([
    ["onboarding", onboardAs],
    ["settings", renameTo],
  ])("holds %s to the same rules", async (_screen, choose) => {
    for (const name of ["Al", `Mary${RLO}nomis`, `Mary${ZERO_WIDTH_SPACE}`]) {
      await choose(name);
      expect(writesTo("profiles")).toEqual([]);
      expect(alert).toHaveBeenCalledTimes(1);
      alert.mockClear();
      screen.unmount();
    }

    await choose("  Mary of Egypt ");
    expect(writesTo("profiles")[0].payload).toMatchObject({
      username: "Mary of Egypt",
      handle: "mary_of_egypt",
    });
  });
});

describe("text written by another member", () => {
  it("is shown on one line, without characters that reorder or hide text", async () => {
    setTable("profiles", [
      {
        id: "user-1",
        group_id: "group-1",
        handle: `mary${RLO}${ZERO_WIDTH_SPACE}_egypt`,
        level: 1,
      },
    ]);
    setTable("groups", [{ id: "group-1", name: `Desert${RLO} Fathers`, invite_code: "ABC123" }]);
    render(<MonasteryScreen />);
    const handle = await screen.findByText("mary_egypt");
    expect(handle.props.numberOfLines).toBe(1);
    expect(screen.getByText("Desert Fathers")).toBeTruthy();
  });
});
