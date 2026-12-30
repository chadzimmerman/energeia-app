import React from "react";
import { render, screen } from "@testing-library/react-native";
import SubscriptionScreen from "@/app/(tabs)/settings/subscription";
import { installSupabaseMock, setSession, setTable } from "@/test/supabaseMock";

jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    useRouter: () => ({ push: jest.fn() }),
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});

jest.mock("@/contexts/SeasonContext", () => ({
  useSeason: () => ({ season: "summer", seasonColor: "#123456", seasonDarkColor: "#012345" }),
}));

// The real icon loads its font after the test has ended.
jest.mock("@expo/vector-icons/FontAwesome", () => () => null);

beforeEach(() => {
  installSupabaseMock();
  setSession("user-1");
});

describe("the subscription screen before subscriptions ship", () => {
  beforeEach(() => {
    setTable("profiles", [
      { is_subscriber: false, subscription_started_at: null, subscription_expires_at: null },
    ]);
  });

  it("shows the coming-soon panel with its teasers", async () => {
    render(<SubscriptionScreen />);
    expect(await screen.findByText("Early Subscriber Benefits")).toBeTruthy();
    expect(screen.getByText("Coming soon")).toBeTruthy();
    expect(screen.getByText(/no payment is needed/i)).toBeTruthy();
    expect(screen.getByText("Exclusive seasonal items")).toBeTruthy();
    expect(screen.getByText("Special companions")).toBeTruthy();
    expect(screen.getByText("Supporting the game's development")).toBeTruthy();
  });

  it("shows no price and no Subscribe button", async () => {
    render(<SubscriptionScreen />);
    await screen.findByText("Early Subscriber Benefits");
    expect(screen.queryByText(/\$/)).toBeNull();
    expect(screen.queryByText(/month/i)).toBeNull();
    expect(screen.queryByText("Subscribe")).toBeNull();
  });
});

it("keeps the active-subscriber view for a subscriber", async () => {
  setTable("profiles", [
    {
      is_subscriber: true,
      subscription_started_at: "2026-01-02T00:00:00Z",
      subscription_expires_at: "2027-01-02T00:00:00Z",
    },
  ]);
  render(<SubscriptionScreen />);
  expect(await screen.findByText("Active Subscriber")).toBeTruthy();
  expect(screen.queryByText("Early Subscriber Benefits")).toBeNull();
});
