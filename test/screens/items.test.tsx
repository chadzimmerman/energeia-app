import React from "react";
import { Alert } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import ItemsTab from "@/app/(tabs)/items-tab";
import {
  installSupabaseMock,
  rpcCalls,
  setRpcError,
  setSession,
  setTable,
  setWriteError,
  writesTo,
} from "@/test/supabaseMock";

jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
    useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  };
});

const mockProfile = {
  id: "user-1",
  level: 1,
  current_health: 50,
  max_health: 100,
  current_energeia: 0,
  energeia_currency: 10,
  player_class: "Monk",
  character_image_path: "monk_male",
};
const mockRefresh = jest.fn();
jest.mock("@/contexts/ProfileContext", () => ({
  useProfile: () => ({
    ...jest.requireActual("@/utils/loadout").EMPTY_LOADOUT,
    profile: mockProfile,
    refreshProfile: mockRefresh,
    handlePetTap: jest.fn(),
  }),
}));

const bread = {
  id: "bread",
  name: "Holy Bread",
  type: "consumable",
  base_energeia_cost: 31,
  image_path: "bread",
  flavor_text: "Warm.",
  description: "Restores health.",
  hidden_stat_type: "health",
  hidden_buff_value: 20,
};

let alert: jest.SpyInstance;

beforeEach(() => {
  installSupabaseMock();
  setSession("user-1");
  setTable("profiles", [{ id: "user-1" }]);
  setTable("user_inventory", [{ id: "row-1", item: bread }]);
  mockRefresh.mockReset().mockResolvedValue(undefined);
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest.spyOn(console, "log").mockImplementation(() => {});
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

// The first render in a cold Jest run (no transform cache, as on CI) takes about
// two seconds, past findByText's one-second default, so the bag is waited for longer.
const FIRST_RENDER = { timeout: 5000 };

/** Opens the bread, and presses one of its buttons. */
const pressOnBread = async (button: "Sell" | "Use", beforePress = () => {}) => {
  render(<ItemsTab />);
  fireEvent.press(await screen.findByText("31", {}, FIRST_RENDER));
  beforePress();
  await act(async () => fireEvent.press(screen.getByText(button)));
};

describe.each([
  ["Sell", { energeia_currency: 25 }, "Sold"],
  ["Use", { current_health: 70 }, "Used"],
] as const)("%s", (button, columns, done) => {
  it("changes the profile and takes the item", async () => {
    await pressOnBread(button);
    expect(writesTo("profiles")).toEqual([{ op: "update", payload: columns }]);
    expect(writesTo("user_inventory")).toEqual([{ op: "delete" }]);
    expect(alert).not.toHaveBeenCalled();
  });

  it("keeps the item and says so when the profile is refused", async () => {
    setWriteError("profiles", new Error("energeia_currency is out of range"));
    await pressOnBread(button);
    expect(writesTo("user_inventory")).toEqual([]);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0][1]).toMatch(/still have/);
  });

  it("does not claim nothing happened when only the item could not be removed", async () => {
    setWriteError("user_inventory", new Error("offline"));
    await pressOnBread(button);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith(done, expect.stringMatching(/could not be removed/));
    expect(mockRefresh).toHaveBeenCalled();
  });

  it("does not claim nothing happened when the page could not refresh", async () => {
    await pressOnBread(button, () => mockRefresh.mockRejectedValue(new Error("offline")));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith("Could Not Refresh", expect.stringMatching(/was saved/));
  });
});

describe("the Beeswax Candle", () => {
  const candle = {
    id: "candle",
    name: "Beeswax Candle",
    type: "consumable",
    base_energeia_cost: 77,
    image_path: "beeswax-candle",
    flavor_text: "Warm light.",
    description: "Lights the way.",
    hidden_stat_type: "energeia",
    hidden_buff_value: 2,
    buff_hours: 24,
  };

  beforeEach(() => setTable("user_inventory", [{ id: "row-1", item: candle }]));

  const pressUse = async (beforePress = () => {}) => {
    render(<ItemsTab />);
    fireEvent.press(await screen.findByText("77", {}, FIRST_RENDER));
    beforePress();
    await act(async () => fireEvent.press(screen.getByText("Use")));
  };

  it("uses one server call and writes nothing directly", async () => {
    await pressUse();
    expect(rpcCalls()).toEqual([["use_consumable", { inventory_id: "row-1" }]]);
    expect(writesTo("profiles")).toEqual([]);
    expect(writesTo("user_inventory")).toEqual([]);
    expect(mockRefresh).toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
  });

  it("says it could not confirm the use and refreshes when the call fails", async () => {
    setRpcError("use_consumable", new Error("offline"));
    await pressUse();
    expect(alert).toHaveBeenCalledWith(
      "Check Your Bag",
      expect.stringMatching(/could not confirm/),
    );
    expect(mockRefresh).toHaveBeenCalled();
  });
});
