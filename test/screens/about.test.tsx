import React from "react";
import { render, screen } from "@testing-library/react-native";
import AboutScreen from "@/app/(tabs)/settings/about";
import { installSupabaseMock, setSession } from "@/test/supabaseMock";

jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});

jest.mock("@/contexts/SeasonContext", () => ({
  useSeason: () => ({ season: "summer", seasonColor: "#123456", seasonDarkColor: "#012345" }),
}));

jest.mock("@expo/vector-icons/FontAwesome", () => () => null);

beforeEach(() => {
  installSupabaseMock();
  setSession("user-1");
});

it("lists feedback, bug, and the social links", () => {
  render(<AboutScreen />);
  expect(screen.getByText("Send Feedback")).toBeTruthy();
  expect(screen.getByText("Report a Bug")).toBeTruthy();
  expect(screen.getByText("Twitter")).toBeTruthy();
  expect(screen.getByText("LinkedIn")).toBeTruthy();
  expect(screen.getByText("Github")).toBeTruthy();
});

it("has no Leave Review or Website row in v1", () => {
  render(<AboutScreen />);
  expect(screen.queryByText("Leave Review")).toBeNull();
  expect(screen.queryByText("Website")).toBeNull();
});
