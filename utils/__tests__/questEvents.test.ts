import { Alert } from "react-native";
import {
  installSupabaseMock,
  queriesTo,
  setTable,
  setTableError,
  setWriteError,
  writesTo,
} from "@/test/supabaseMock";
import { advanceQuest, rollForScroll, takeBossAttack, type Scorer } from "../questEvents";

const HIT = 0;
const MISS = 0.99;

const scorer: Scorer = { difficulty: 5, playerClass: "Noble", level: 0, energeia: 0 };

const activeQuest = (story: object = {}, progress: object = {}) =>
  setTable("user_story_progress", [
    {
      id: "progress-1",
      current_count: 2,
      last_boss_attack_date: null,
      seasonal_stories: {
        title: "Dragon",
        quest_type: "collection",
        required_items_count: 10,
        required_item_name: "Bead",
        reward_energeia: 50,
        season: "spring",
        part_number: 1,
        boss_difficulty: 2,
        ...story,
      },
      ...progress,
    },
  ]);

const roll = (value: number) => jest.spyOn(Math, "random").mockReturnValue(value);
const lastUpdate = () => writesTo("user_story_progress").at(-1)?.payload;

let shown: string[];

beforeEach(() => {
  installSupabaseMock();
  shown = [];
  globalThis.alert = (message?: unknown) => shown.push(String(message));
  jest.spyOn(Alert, "alert").mockImplementation((title) => shown.push(title));
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest.useFakeTimers({ now: new Date(2026, 3, 15, 9) });
  roll(HIT);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("advanceQuest, collecting", () => {
  it("adds one item on a lucky press", async () => {
    activeQuest();
    await advanceQuest("user-1", scorer);
    expect(lastUpdate()).toEqual({ current_count: 3, is_completed: false, completed_at: null });
    expect(shown).toEqual(["✨ You found a Bead! (3/10)"]);
  });

  it.each([
    [0.166, 1],
    [0.167, 0],
  ])("finds something about one press in six (roll %p)", async (value, writes) => {
    activeQuest();
    roll(value);
    await advanceQuest("user-1", scorer);
    expect(writesTo("user_story_progress")).toHaveLength(writes);
    expect(shown).toHaveLength(writes);
  });

  it("looks only for this player's unfinished, unpaused quest", async () => {
    activeQuest();
    await advanceQuest("user-1", scorer);
    const [read, update] = queriesTo("user_story_progress");
    expect(read).toContainEqual(["eq", "user_id", "user-1"]);
    expect(read).toContainEqual(["eq", "is_completed", false]);
    expect(read).toContainEqual(["or", "is_paused.eq.false,is_paused.is.null"]);
    expect(read).toContainEqual(["order", "id", { ascending: true }]);
    expect(update).toContainEqual(["eq", "id", "progress-1"]);
  });

  it("does nothing without an active quest, or when it cannot be read", async () => {
    await advanceQuest("user-1", scorer);
    setTableError("user_story_progress", new Error("offline"));
    await advanceQuest("user-1", scorer);
    expect(writesTo("user_story_progress")).toEqual([]);
    expect(shown).toEqual([]);
  });

  it("claims nothing when the update is refused", async () => {
    activeQuest({ required_items_count: 3 });
    setWriteError("user_story_progress", new Error("denied"));
    await advanceQuest("user-1", scorer);
    expect(shown).toEqual([]);
    expect(writesTo("profiles")).toEqual([]);
  });
});

describe("advanceQuest, fighting", () => {
  const fight = { quest_type: "fight", required_items_count: 100 };

  it("deals damage on every press, with no roll", async () => {
    activeQuest(fight);
    roll(MISS);
    await advanceQuest("user-1", scorer);
    expect(lastUpdate()).toMatchObject({ current_count: 7 });
    expect(shown).toEqual(["⚔️ You dealt 5 damage! (7/100 HP dealt)"]);
    expect(queriesTo("user_inventory")).toEqual([]);
  });

  it("strikes with a fighter's equipped defense", async () => {
    activeQuest(fight);
    setTable("user_inventory", [{ item: { hidden_stat_type: "defense", hidden_buff_value: 10 } }]);
    await advanceQuest("user-1", { ...scorer, playerClass: "Fighter" });
    expect(lastUpdate()).toMatchObject({ current_count: 17 });

    const [gear] = queriesTo("user_inventory");
    expect(gear).toContainEqual(["eq", "user_id", "user-1"]);
    expect(gear).toContainEqual(["eq", "is_equipped", true]);
  });
});

describe("finishing a quest part", () => {
  const finishing = { required_items_count: 3 };
  const profile = {
    current_energeia: 10,
    energeia_currency: 5,
    level: 1,
    max_health: 100,
    player_class: "Monk",
  };

  beforeEach(() => setTable("profiles", [profile]));

  it("marks it complete, pays the reward and starts the next part", async () => {
    activeQuest(finishing);
    setTable("seasonal_stories", [{ id: 12 }]);
    setTable("items_master", [{ id: "cloak", name: "Cloak" }]);
    await advanceQuest("user-1", scorer);

    expect(writesTo("user_story_progress")).toEqual([
      {
        op: "update",
        payload: {
          current_count: 3,
          is_completed: true,
          completed_at: new Date(2026, 3, 15, 9).toISOString(),
        },
      },
      { op: "insert", payload: [{ user_id: "user-1", story_id: 12, current_count: 0 }] },
    ]);
    expect(writesTo("profiles")).toEqual([
      { op: "update", payload: { current_energeia: 60, energeia_currency: 55, level: 1 } },
    ]);
    expect(queriesTo("profiles").at(-1)).toContainEqual(["eq", "id", "user-1"]);
    expect(queriesTo("seasonal_stories")[0]).toEqual(
      expect.arrayContaining([
        ["eq", "season", "spring"],
        ["eq", "part_number", 2],
      ]),
    );
    // Equipment is for the final part only.
    expect(writesTo("user_inventory")).toEqual([]);
    expect(shown).toEqual([
      "🏆 Quest Part Complete!\nYou earned 50 Energeia. Check your Storyline tab!",
    ]);
  });

  it("grants the class's equipment with the final part", async () => {
    activeQuest(finishing);
    setTable("items_master", [{ id: "cloak", name: "Cloak" }]);
    await advanceQuest("user-1", scorer);

    expect(queriesTo("items_master")[0]).toEqual(
      expect.arrayContaining([
        ["eq", "required_class", "Monk"],
        ["eq", "is_quest_reward", true],
        ["eq", "season", "spring"],
      ]),
    );
    expect(queriesTo("user_inventory")[0]).toEqual([
      [
        "upsert",
        { user_id: "user-1", item_master_id: "cloak", quantity: 1, is_equipped: false },
        // Without these a second completion would throw, or grant a duplicate.
        { onConflict: "user_id, item_master_id", ignoreDuplicates: true },
      ],
    ]);
    expect(shown[0]).toContain("\n✨ You received: Cloak!");
  });

  it("finishes without equipment when there is none for the player", async () => {
    activeQuest(finishing);
    await advanceQuest("user-1", scorer);
    expect(shown).toHaveLength(1);

    setTable("profiles", [{ ...profile, player_class: null }]);
    setTable("items_master", [{ id: "cloak", name: "Cloak" }]);
    await advanceQuest("user-1", scorer);
    expect(shown[1]).not.toContain("Cloak");
    expect(writesTo("user_inventory")).toEqual([]);
  });

  it("pays nothing for a story with no reward, or a profile it cannot read", async () => {
    activeQuest({ ...finishing, reward_energeia: null });
    await advanceQuest("user-1", scorer);
    expect(writesTo("profiles")[0].payload).toMatchObject({ energeia_currency: 5 });

    installSupabaseMock();
    activeQuest(finishing);
    await advanceQuest("user-1", scorer);
    expect(writesTo("profiles")).toEqual([]);
    expect(shown.at(-1)).toContain("Quest Part Complete!");
    expect(console.error).not.toHaveBeenCalled();
  });

  it("logs a failure instead of breaking the habit press that caused it", async () => {
    setTable("user_story_progress", () => {
      throw new Error("boom");
    });
    await expect(advanceQuest("user-1", scorer)).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalledWith("Story drop error:", expect.any(Error));
  });
});

describe("takeBossAttack", () => {
  const fight = { quest_type: "fight" };

  beforeEach(() => setTable("profiles", [{ current_health: 50, max_health: 100 }]));

  it("strikes, and records the day so it cannot strike twice", async () => {
    activeQuest(fight);
    await takeBossAttack("user-1");

    expect(writesTo("profiles")).toEqual([{ op: "update", payload: { current_health: 46 } }]);
    expect(lastUpdate()).toEqual({ last_boss_attack_date: "2026-04-15" });
    expect(shown).toEqual(["⚔️ The Dragon attacks!\nYou took 4 damage!"]);
    expect(queriesTo("profiles").at(-1)).toContainEqual(["eq", "id", "user-1"]);
    expect(queriesTo("user_story_progress").at(-1)).toContainEqual(["eq", "id", "progress-1"]);
  });

  it("looks only for this player's unfinished, unpaused quest", async () => {
    activeQuest(fight);
    await takeBossAttack("user-1");
    const [read] = queriesTo("user_story_progress");
    expect(read).toContainEqual(["eq", "user_id", "user-1"]);
    expect(read).toContainEqual(["eq", "is_completed", false]);
    expect(read).toContainEqual(["eq", "is_paused", false]);
    expect(read).toContainEqual(["order", "id", { ascending: true }]);
  });

  it("leaves a player it already struck today alone, and strikes again tomorrow", async () => {
    activeQuest(fight, { last_boss_attack_date: "2026-04-15" });
    await takeBossAttack("user-1");
    expect(writesTo("profiles")).toEqual([]);

    activeQuest(fight, { last_boss_attack_date: "2026-04-14" });
    await takeBossAttack("user-1");
    expect(writesTo("profiles")).toHaveLength(1);
  });

  it("has no boss in a collection quest, or with no quest at all", async () => {
    await takeBossAttack("user-1");
    activeQuest();
    await takeBossAttack("user-1");
    expect(writesTo("profiles")).toEqual([]);
    expect(console.error).not.toHaveBeenCalled();
  });

  it("hits harder for yesterday's red logs, and says so", async () => {
    activeQuest({ ...fight, boss_difficulty: null });
    setTable("profiles", [{ current_health: 500, max_health: 1000 }]);
    setTable("habit_logs", [{ id: 1 }, { id: 2 }]);
    await takeBossAttack("user-1");

    expect(writesTo("profiles")[0].payload).toEqual({ current_health: 478 });
    expect(shown[0]).toContain("\n(2 bad habits yesterday made it hit harder!)");
    expect(queriesTo("habit_logs")[0]).toEqual(
      expect.arrayContaining([
        ["eq", "user_id", "user-1"],
        ["eq", "status", "red"],
        ["eq", "log_date", "2026-04-14"],
      ]),
    );
  });

  it("counts a single red log in the singular", async () => {
    activeQuest(fight);
    setTable("habit_logs", [{ id: 1 }]);
    await takeBossAttack("user-1");
    expect(shown[0]).toContain("\n(1 bad habit yesterday made it hit harder!)");
  });

  it("cannot take health below zero", async () => {
    activeQuest(fight);
    setTable("profiles", [{ current_health: 1, max_health: 100 }]);
    await takeBossAttack("user-1");
    expect(writesTo("profiles")[0].payload).toEqual({ current_health: 0 });
  });

  it("does not record a strike it could not land", async () => {
    activeQuest(fight);
    setTable("profiles", []);
    await takeBossAttack("user-1");
    expect(writesTo("user_story_progress")).toEqual([]);
    expect(console.error).not.toHaveBeenCalled();
  });

  it("logs a failure instead of blocking the screen that opened", async () => {
    setTable("user_story_progress", () => {
      throw new Error("boom");
    });
    await expect(takeBossAttack("user-1")).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalledWith("Boss attack error:", expect.any(Error));
  });
});

describe("rollForScroll", () => {
  beforeEach(() => setTable("items_master", [{ id: "scroll" }]));

  it("adds the player's first notice", async () => {
    await rollForScroll("user-1");
    expect(writesTo("user_inventory")).toEqual([
      { op: "insert", payload: { user_id: "user-1", item_master_id: "scroll", quantity: 1 } },
    ]);
    expect(queriesTo("items_master")[0]).toContainEqual(["eq", "image_path", "help-wanted-scroll"]);
    expect(queriesTo("user_inventory")[0]).toEqual(
      expect.arrayContaining([
        ["eq", "user_id", "user-1"],
        ["eq", "item_master_id", "scroll"],
      ]),
    );
    expect(Alert.alert).toHaveBeenCalledWith(
      "📜 Help Wanted!",
      expect.stringContaining("Check your inventory!"),
    );
  });

  it("stacks onto a notice already held", async () => {
    setTable("user_inventory", [{ id: "row", quantity: 2 }]);
    await rollForScroll("user-1");
    expect(writesTo("user_inventory")).toEqual([{ op: "update", payload: { quantity: 3 } }]);
    expect(queriesTo("user_inventory")[1]).toContainEqual(["eq", "id", "row"]);
  });

  it.each([
    [0.02, 1],
    [0.021, 0],
  ])("drops about one press in fifty (roll %p)", async (value, drops) => {
    roll(value);
    await rollForScroll("user-1");
    expect(shown).toHaveLength(drops);
    expect(writesTo("user_inventory")).toHaveLength(drops);
  });

  it("drops nothing when the notice is not in the catalog", async () => {
    setTable("items_master", []);
    await rollForScroll("user-1");
    expect(shown).toEqual([]);
    expect(writesTo("user_inventory")).toEqual([]);
  });
});
