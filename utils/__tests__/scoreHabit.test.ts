import {
  installSupabaseMock,
  queriesTo,
  setTable,
  setTableError,
  setWriteError,
  writesTo,
} from "@/test/supabaseMock";
import { advanceQuest, rollForScroll } from "../questEvents";
import { scoreHabit } from "../scoreHabit";

jest.mock("../questEvents", () => ({ advanceQuest: jest.fn(), rollForScroll: jest.fn() }));

const habit = (overrides: object = {}) =>
  setTable("user_habits", [
    {
      is_positive: true,
      is_negative: true,
      streak_level: 0,
      difficulty: 5,
      reset_frequency: "Weekly",
      ...overrides,
    },
  ]);

const profile = (overrides: object = {}) =>
  setTable("profiles", [
    {
      current_health: 50,
      max_health: 100,
      base_max_health: 100,
      current_energeia: 10,
      level: 1,
      energeia_currency: 5,
      player_class: "Fighter",
      ...overrides,
    },
  ]);

const gear = (stat: string, value: number) => ({
  item: { hidden_stat_type: stat, hidden_buff_value: value },
});

const achievements = () =>
  writesTo("user_achievements").map((write) => write.payload?.achievement_id);

const up = () => scoreHabit("user-1", "habit-1", "up");
const down = () => scoreHabit("user-1", "habit-1", "down");

let shown: string[];

beforeEach(() => {
  installSupabaseMock();
  jest.clearAllMocks();
  shown = [];
  globalThis.alert = (message?: unknown) => shown.push(String(message));
  // A Wednesday.
  jest.useFakeTimers({ now: new Date(2026, 3, 15, 9) });
  habit();
  profile();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("a positive press", () => {
  it("raises the streak, pays the player and logs a green day", async () => {
    await expect(up()).resolves.toEqual({ died: false });

    expect(writesTo("user_habits")).toEqual([{ op: "update", payload: { streak_level: 1 } }]);
    expect(writesTo("profiles")).toEqual([
      {
        op: "update",
        payload: { current_health: 50, current_energeia: 13, level: 1, energeia_currency: 8 },
      },
    ]);
    expect(queriesTo("habit_logs").at(-1)).toEqual([
      [
        "upsert",
        {
          habit_id: "habit-1",
          user_id: "user-1",
          log_date: "2026-04-15",
          status: "green",
          notes: "Auto-logged via button press. Streak: 1",
        },
        { onConflict: "habit_id, log_date" },
      ],
    ]);
    expect(achievements()).toEqual(["first_task"]);
    expect(shown).toEqual([]);
  });

  it("touches only this habit and this player", async () => {
    await up();
    const [read, write] = queriesTo("user_habits");
    expect(read).toContainEqual(["eq", "id", "habit-1"]);
    expect(read).toContainEqual(["eq", "user_id", "user-1"]);
    expect(write).toContainEqual(["eq", "id", "habit-1"]);
    for (const query of queriesTo("profiles")) expect(query).toContainEqual(["eq", "id", "user-1"]);
  });

  it("does not raise the streak twice in one period", async () => {
    setTable("habit_logs", [{ id: "log" }]);
    await up();
    expect(writesTo("user_habits")[0].payload).toEqual({ streak_level: 0 });
    // This habit's green logs, from Monday to today.
    expect(queriesTo("habit_logs")[0]).toEqual(
      expect.arrayContaining([
        ["eq", "habit_id", "habit-1"],
        ["eq", "user_id", "user-1"],
        ["eq", "status", "green"],
        ["gte", "log_date", "2026-04-13"],
        ["lte", "log_date", "2026-04-15"],
      ]),
    );
  });

  it("adds each equipped bonus to its own number", async () => {
    setTable("user_inventory", [gear("energeia", 2), gear("currency", 4), gear("defense", 9)]);
    await up();
    expect(writesTo("profiles")[0].payload).toMatchObject({
      current_energeia: 15,
      energeia_currency: 12,
    });
    const [read] = queriesTo("user_inventory");
    expect(read).toContainEqual(["eq", "user_id", "user-1"]);
    expect(read).toContainEqual(["eq", "is_equipped", true]);
  });

  it("announces a level up with the health it brought", async () => {
    profile({ current_energeia: 99, level: 9, max_health: 110 });
    setTable("user_inventory", [gear("energeia", 200), gear("health", 10)]);
    await up();
    expect(writesTo("profiles")[0].payload).toMatchObject({ level: 10, max_health: 125 });
    expect(shown).toEqual([
      "You have reached Level 10!\nMax health increased to 125 and fully restored.",
    ]);
    expect(achievements()).toEqual(["first_task", "level_10"]);
  });

  it("moves the quest along with the numbers from before the press", async () => {
    await up();
    expect(advanceQuest).toHaveBeenCalledWith("user-1", {
      difficulty: 5,
      playerClass: "Fighter",
      level: 1,
      energeia: 10,
    });
    expect(rollForScroll).toHaveBeenCalledWith("user-1");
  });

  it("passes no class rather than null for a player without one", async () => {
    profile({ player_class: null });
    await up();
    expect(advanceQuest).toHaveBeenCalledWith(
      "user-1",
      expect.objectContaining({ playerClass: "" }),
    );
  });
});

describe("a negative press", () => {
  it("costs streak, health and energeia, and logs a red day", async () => {
    habit({ streak_level: 3 });
    await expect(down()).resolves.toEqual({ died: false });

    expect(writesTo("user_habits")[0].payload).toEqual({ streak_level: 2 });
    expect(writesTo("profiles")[0].payload).toEqual({
      current_health: 44,
      current_energeia: 6,
      level: 1,
      energeia_currency: 5,
    });
    expect(writesTo("habit_logs")[0].payload).toMatchObject({ status: "red" });
  });

  it("reads no gear or past logs, and moves no quest", async () => {
    await down();
    expect(queriesTo("user_inventory")).toEqual([]);
    expect(queriesTo("habit_logs")).toHaveLength(1);
    expect(advanceQuest).not.toHaveBeenCalled();
    expect(rollForScroll).not.toHaveBeenCalled();
    expect(achievements()).toEqual([]);
  });
});

describe("dying", () => {
  beforeEach(() => profile({ current_health: 3, max_health: 120, level: 12 }));

  it("resets the player, takes one random item and names it", async () => {
    jest.spyOn(Math, "random").mockReturnValue(0.6);
    setTable("user_inventory", [
      { id: "row-1", item_master_id: "sword" },
      { id: "row-2", item_master_id: "crown" },
    ]);
    setTable("items_master", [{ name: "Crown" }]);

    await expect(down()).resolves.toEqual({ died: true, lostItemName: "Crown" });

    expect(writesTo("profiles")).toEqual([
      {
        op: "update",
        payload: { level: 1, current_energeia: 0, energeia_currency: 0, current_health: 120 },
      },
    ]);
    expect(queriesTo("profiles").at(-1)).toContainEqual(["eq", "id", "user-1"]);
    expect(queriesTo("user_inventory")).toEqual([
      [
        ["select", "id, item_master_id"],
        ["eq", "user_id", "user-1"],
      ],
      [["delete"], ["eq", "id", "row-2"]],
    ]);
    expect(queriesTo("items_master")[0]).toContainEqual(["eq", "id", "crown"]);
    expect(writesTo("habit_logs")[0].payload).toMatchObject({
      status: "red",
      notes: "Fallen. Streak: -1",
    });
    // Level 12 before the fall, but nobody is congratulated for dying.
    expect(achievements()).toEqual([]);
  });

  it("takes nothing from an empty bag", async () => {
    await expect(down()).resolves.toEqual({ died: true, lostItemName: null });
    expect(writesTo("user_inventory")).toEqual([]);
  });

  it("takes nothing when the fall itself could not be saved", async () => {
    setTable("user_inventory", [{ id: "row-1", item_master_id: "sword" }]);
    setWriteError("profiles", new Error("denied"));
    await expect(down()).rejects.toThrow("denied");
    expect(writesTo("user_inventory")).toEqual([]);
  });

  it("still takes an item it cannot name", async () => {
    setTable("user_inventory", [{ id: "row-1", item_master_id: "sword" }]);
    await expect(down()).resolves.toEqual({ died: true, lostItemName: null });
    expect(writesTo("user_inventory")).toEqual([{ op: "delete" }]);
  });
});

describe("refusing a press", () => {
  it.each([
    ["up", { is_positive: false }],
    ["down", { is_negative: false }],
  ] as const)("does not score %s a habit that is not made for it", async (direction, limits) => {
    habit(limits);
    await expect(scoreHabit("user-1", "habit-1", direction)).rejects.toThrow(
      `Habit habit-1 cannot be scored ${direction}.`,
    );
    expect(writesTo("user_habits")).toEqual([]);
    expect(writesTo("profiles")).toEqual([]);
  });

  it("writes nothing when the habit or profile is missing", async () => {
    setTable("profiles", []);
    await expect(up()).rejects.toThrow("Profile not found.");
    setTable("user_habits", []);
    await expect(up()).rejects.toThrow("Habit not found.");
    expect(writesTo("user_habits")).toEqual([]);
  });

  it.each(["user_habits", "profiles"])("passes on the error when %s is offline", async (table) => {
    setTableError(table, new Error("offline"));
    await expect(up()).rejects.toThrow("offline");
    expect(writesTo("user_habits")).toEqual([]);
  });

  it("does not pay for a streak that would not save", async () => {
    setWriteError("user_habits", new Error("denied"));
    await expect(up()).rejects.toThrow("denied");
    expect(writesTo("profiles")).toEqual([]);
  });

  it("does not log a press whose reward would not save", async () => {
    setWriteError("profiles", new Error("denied"));
    await expect(up()).rejects.toThrow("denied");
    expect(writesTo("habit_logs")).toEqual([]);
    expect(achievements()).toEqual([]);
  });

  it("keeps the press when only the calendar log fails", async () => {
    const logged = jest.spyOn(console, "error").mockImplementation(() => {});
    setWriteError("habit_logs", new Error("denied"));
    await expect(up()).resolves.toEqual({ died: false });
    expect(logged).toHaveBeenCalledWith("Calendar Log Error:", "denied");
    expect(advanceQuest).toHaveBeenCalled();
  });
});

describe("the candle buff", () => {
  // The fake clock is 2026-04-15 09:00 local.
  const in1Hour = new Date(2026, 3, 15, 10).toISOString();
  const an1HourAgo = new Date(2026, 3, 15, 8).toISOString();

  it("pays one extra energeia and one extra coin on a positive press", async () => {
    profile({ buff_until: in1Hour });
    await up();
    expect(writesTo("profiles")[0].payload).toMatchObject({
      current_energeia: 14,
      energeia_currency: 9,
    });
  });

  it("does not pay the extra on a negative press", async () => {
    profile({ buff_until: in1Hour });
    await down();
    expect(writesTo("profiles")[0].payload).toEqual({
      current_health: 42,
      current_energeia: 5,
      level: 1,
      energeia_currency: 5,
    });
  });

  it("stacks on top of equipped gear", async () => {
    profile({ buff_until: in1Hour });
    setTable("user_inventory", [gear("energeia", 2), gear("currency", 4)]);
    await up();
    expect(writesTo("profiles")[0].payload).toMatchObject({
      current_energeia: 16,
      energeia_currency: 13,
    });
  });

  it("pays nothing extra once the buff has run out", async () => {
    profile({ buff_until: an1HourAgo });
    await up();
    expect(writesTo("profiles")[0].payload).toMatchObject({
      current_energeia: 13,
      energeia_currency: 8,
    });
  });

  it("asks for the buff end time when it reads the profile", async () => {
    await up();
    const [read] = queriesTo("profiles");
    expect(read).toContainEqual(["eq", "id", "user-1"]);
    expect(
      read.some(([name, value]) => name === "select" && String(value).includes("buff_until")),
    ).toBe(true);
  });
});
