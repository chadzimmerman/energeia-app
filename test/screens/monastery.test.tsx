import React from "react";
import { Alert } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import MonasteryScreen from "@/app/(tabs)/settings/monastery";
import {
  installSupabaseMock,
  rpcCalls,
  setRpc,
  setRpcError,
  setSession,
  setTable,
  writesTo,
} from "@/test/supabaseMock";

jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return { useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) };
});

const CODE = "0123456789AB";
let alert: jest.SpyInstance;

beforeEach(() => {
  installSupabaseMock();
  setSession("user-1");
  jest.spyOn(console, "error").mockImplementation(() => {});
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

const press = (label: string) => act(async () => fireEvent.press(screen.getByText(label)));

/** Presses a button of the dialog on screen. */
const answer = (label: string) =>
  act(async () =>
    alert.mock.calls
      .at(-1)[2]
      .find((b: any) => b.text === label)
      .onPress(),
  );

const expectNoGroupWrites = () => {
  for (const table of ["profiles", "groups", "group_story_progress", "user_inventory"]) {
    expect(writesTo(table)).toEqual([]);
  }
};

describe("without a group", () => {
  beforeEach(() => setTable("profiles", [{ id: "user-1", group_id: null }]));

  const join = async () => {
    render(<MonasteryScreen />);
    fireEvent.press(await screen.findByText("Join with Invite Code"));
    fireEvent.changeText(screen.getByPlaceholderText("Invite code"), CODE);
    await press("Join");
  };

  it("joins by code, leaving the checks to the database", async () => {
    setRpc("join_group_result", "joined");
    await join();
    expect(rpcCalls()).toEqual([["join_group", { code: CODE }], ["join_group_result"]]);
    expectNoGroupWrites();
    expect(writesTo("user_achievements")).toHaveLength(1);
    expect(alert).not.toHaveBeenCalled();
  });

  it("has room for a long code", async () => {
    render(<MonasteryScreen />);
    fireEvent.press(await screen.findByText("Join with Invite Code"));
    const input = screen.getByPlaceholderText("Invite code");
    expect(input.props.maxLength).toBeGreaterThanOrEqual(CODE.length);
  });

  it.each([
    ["not_found", "Not Found"],
    ["full", "Group Full"],
    ["already_in_group", "Already in a Group"],
    ["rate_limited", "Too Many Attempts"],
  ])("explains %s", async (result, title) => {
    setRpc("join_group_result", result);
    await join();
    expect(alert).toHaveBeenCalledWith(title, expect.any(String));
    expect(writesTo("user_achievements")).toEqual([]);
  });

  it("does not call a join failed when it cannot tell", async () => {
    setRpcError("join_group_result", new Error("offline"));
    setRpcError("get_my_group_id", new Error("offline"));
    await join();
    expect(alert).toHaveBeenCalledWith("Not Sure", expect.any(String));
  });

  it("says so when a group could not be created", async () => {
    setRpcError("create_group", new Error("denied"));
    render(<MonasteryScreen />);
    fireEvent.press(await screen.findByText("Create a Group"));
    fireEvent.changeText(screen.getByPlaceholderText(/Desert Fathers/), "Fathers");
    await press("Create");
    expect(alert).toHaveBeenCalledWith("Error", expect.any(String));
    expect(writesTo("user_achievements")).toEqual([]);
  });
});

describe("in a group", () => {
  const notice = { id: "notice", name: "Help Wanted", image_path: "help-wanted-scroll" };

  beforeEach(() => {
    setTable("profiles", [{ id: "user-1", group_id: "group-1", level: 1 }]);
    setTable("groups", [{ id: "group-1", name: "Fathers", invite_code: CODE }]);
    setTable("items_master", [notice]);
    setTable("user_inventory", [{ id: "held", quantity: 1 }]);
    setTable("group_quests", [{ id: 7, title: "The Healer" }]);
  });

  it("leaves through the database function", async () => {
    render(<MonasteryScreen />);
    fireEvent.press(await screen.findByText("Leave Group"));
    await answer("Leave");
    expect(rpcCalls()).toEqual([["leave_group"]]);
    expectNoGroupWrites();
    expect(screen.getByText("Create a Group")).toBeTruthy();
  });

  it("stays on the group when leaving fails", async () => {
    setRpcError("leave_group", new Error("offline"));
    render(<MonasteryScreen />);
    fireEvent.press(await screen.findByText("Leave Group"));
    await answer("Leave");
    expect(alert).toHaveBeenLastCalledWith("Error", expect.any(String));
    expect(screen.getByText("Leave Group")).toBeTruthy();
  });

  it("starts a quest and uses the notice in one call", async () => {
    render(<MonasteryScreen />);
    fireEvent.press(await screen.findByText("+ Add Quest"));
    await press("The Healer");
    await answer("Begin Quest");
    expect(rpcCalls()).toEqual([["start_group_quest", { quest: 7 }]]);
    expectNoGroupWrites();
  });

  it("abandons the quest through the database function", async () => {
    setTable("group_story_progress", [
      { id: "p-1", quest_id: 7, current_count: 0, group_quests: { title: "The Healer" } },
    ]);
    render(<MonasteryScreen />);
    fireEvent.press(await screen.findByText("Abandon Quest"));
    await answer("Abandon");
    expect(rpcCalls()).toEqual([["abandon_group_quest", { quest: 7 }]]);
    expectNoGroupWrites();
    expect(screen.queryByText("The Healer")).toBeNull();
  });

  it("keeps showing a quest that could not be abandoned", async () => {
    setTable("group_story_progress", [
      { id: "p-1", quest_id: 7, current_count: 0, group_quests: { title: "The Healer" } },
    ]);
    setRpcError("abandon_group_quest", new Error("offline"));
    render(<MonasteryScreen />);
    fireEvent.press(await screen.findByText("Abandon Quest"));
    await answer("Abandon");
    expect(alert).toHaveBeenLastCalledWith("Error", expect.any(String));
    expect(screen.getByText("The Healer")).toBeTruthy();
  });
});
