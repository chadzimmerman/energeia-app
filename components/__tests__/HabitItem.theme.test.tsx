import React from "react";
import { render } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import HabitItem from "../HabitItem";
import Colors from "@/constants/Colors";
import { useColorScheme } from "@/components/useColorScheme";

jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Medium: "medium", Light: "light" },
}));
jest.mock("@/components/useColorScheme", () => ({ useColorScheme: jest.fn(() => "light") }));
jest.mock("@/contexts/SeasonContext", () => ({
  useSeason: () => ({ season: "winter", seasonColor: "#4A8FB5", seasonDarkColor: "#2E6A8A" }),
}));

const mockedScheme = useColorScheme as jest.Mock;

const habit = {
  id: "h1",
  title: "Evening reading",
  is_positive: true,
  is_negative: true,
  streak_level: 2,
  difficulty: 3,
  reset_frequency: "Weekly",
};

const renderIn = (scheme: "light" | "dark") => {
  mockedScheme.mockReturnValue(scheme);
  return render(
    <HabitItem
      habit={habit}
      onScore={jest.fn()}
      onEdit={jest.fn()}
      drag={jest.fn()}
      isActive={false}
    />,
  );
};

const flatten = (style: unknown) => StyleSheet.flatten(style as never) as Record<string, unknown>;

describe("HabitItem by colour scheme", () => {
  afterEach(() => mockedScheme.mockReset().mockReturnValue("light"));

  it("keeps the light card: white, shadowed, 8px radius, no outline", () => {
    const screen = renderIn("light");
    const wrapper = screen.UNSAFE_root.findAll(
      (node: { props: { style?: unknown } }) =>
        node.props.style && flatten(node.props.style).borderRadius === 8,
    );
    expect(wrapper.length).toBeGreaterThan(0);
    const style = flatten(wrapper[0].props.style);
    expect(style.backgroundColor).toBe(Colors.light.surface);
    expect(style.shadowOpacity).toBe(0.1);
    expect(style.borderWidth).toBeUndefined();
  });

  it("paints the dark card with a 2px border, 4px radius and no shadow", () => {
    const screen = renderIn("dark");
    const wrapper = screen.UNSAFE_root.findAll(
      (node: { props: { style?: unknown } }) =>
        node.props.style && flatten(node.props.style).borderRadius === 4,
    );
    expect(wrapper.length).toBeGreaterThan(0);
    const style = flatten(wrapper[0].props.style);
    expect(style.backgroundColor).toBe(Colors.dark.surface);
    expect(style.borderWidth).toBe(2);
    expect(style.borderColor).toBe(Colors.dark.border);
    expect(style.shadowOpacity).toBe(0);
  });

  it("uses readable title and ink icons in dark mode", () => {
    const screen = renderIn("dark");
    const title = screen.getByText("Evening reading");
    expect(flatten(title.props.style).color).toBe(Colors.dark.text);
    expect(screen.getByTestId("habit-score-up").props.style).toBeDefined();
  });

  it("keeps the streak tier colour on the +/- buttons in both schemes", () => {
    for (const scheme of ["light", "dark"] as const) {
      const screen = renderIn(scheme);
      const up = flatten(screen.getByTestId("habit-score-up").props.style);
      expect(up.backgroundColor).toBe("#4CAF50");
    }
  });
});
