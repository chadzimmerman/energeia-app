import { installSupabaseMock, queriesTo, setTable, writesTo } from "@/test/supabaseMock";
import { CURRENT_DATA_VERSION } from "../migrations";
import {
  baseMaxHealth,
  loadProfile,
  syncMaxHealth,
  unequipMismatched,
  type Profile,
} from "../profileSync";

const profile = (overrides: Partial<Profile> = {}): Profile => ({
  id: "user-1",
  username: "Chad",
  current_health: 80,
  base_max_health: 100,
  max_health: 100,
  current_energeia: 0,
  max_energeia: 100,
  energeia_currency: 0,
  level: 1,
  character_image_path: "monk_female",
  player_class: "Monk",
  group_id: null,
  data_version: CURRENT_DATA_VERSION,
  ...overrides,
});

const healthGear = (value: number) => ({
  item: { hidden_stat_type: "health", hidden_buff_value: value },
});

beforeEach(installSupabaseMock);

describe("loadProfile", () => {
  it("reads the user's own row and writes nothing when it is current", async () => {
    setTable("profiles", [{ ...profile() }]);
    await expect(loadProfile("user-1")).resolves.toEqual(profile());
    expect(queriesTo("profiles")).toEqual([[["select", "*"], ["eq", "id", "user-1"], ["single"]]]);
  });

  it("creates a missing row at the current version, then reads it back", async () => {
    let reads = 0;
    setTable("profiles", (query) =>
      query[0][0] === "select" && reads++ === 0 ? [] : [{ ...profile() }],
    );
    await expect(loadProfile("user-1")).resolves.toEqual(profile());
    expect(writesTo("profiles")).toEqual([
      {
        op: "upsert",
        payload: {
          id: "user-1",
          current_health: 100,
          base_max_health: 100,
          max_health: 100,
          current_energeia: 0,
          energeia_currency: 0,
          level: 1,
          data_version: CURRENT_DATA_VERSION,
        },
      },
    ]);
  });

  it("is null when the row cannot be created either", async () => {
    await expect(loadProfile("user-1")).resolves.toBeNull();
  });

  it.each([[0], [null]])("migrates a row at version %p, then reads it again", async (version) => {
    setTable("profiles", [{ ...profile(), data_version: version }]);
    await loadProfile("user-1");
    expect(writesTo("profiles").at(-1)?.payload).toEqual({ data_version: CURRENT_DATA_VERSION });
    expect(queriesTo("profiles").at(-1)?.[0]).toEqual(["select", "*"]);
  });
});

describe("unequipMismatched", () => {
  it("takes off only what the player can no longer wear", async () => {
    setTable("user_inventory", [
      { id: "robe", item: { required_class: "monk", gender: "female" } },
      { id: "armor", item: { required_class: "fighter", gender: null } },
      { id: "cassock", item: { required_class: null, gender: "male" } },
      { id: "gone", item: null },
    ]);
    await unequipMismatched("user-1", profile());

    const [read, unequip] = queriesTo("user_inventory");
    expect(read).toContainEqual(["eq", "user_id", "user-1"]);
    expect(read).toContainEqual(["eq", "is_equipped", true]);
    expect(unequip).toEqual([
      ["update", { is_equipped: false }],
      ["in", "id", ["armor", "cassock"]],
    ]);
  });

  it("writes nothing when everything fits", async () => {
    setTable("user_inventory", [{ id: "robe", item: { required_class: "monk" } }]);
    await unequipMismatched("user-1", profile());
    expect(writesTo("user_inventory")).toEqual([]);
  });
});

describe("baseMaxHealth", () => {
  it("is the stored base", () => {
    expect(baseMaxHealth(profile({ base_max_health: 120 }), [healthGear(10)])).toBe(120);
  });

  it("is worked back from max health when the column is missing, never reset to 100", () => {
    const legacy = profile({ max_health: 160, base_max_health: undefined });
    expect(baseMaxHealth(legacy, [healthGear(10)])).toBe(150);
  });
});

describe("syncMaxHealth", () => {
  it("returns the same profile and writes nothing when it is already right", async () => {
    const current = profile();
    expect(await syncMaxHealth("user-1", current, [])).toBe(current);
    expect(writesTo("profiles")).toEqual([]);
  });

  it("raises the ceiling for gear without healing", async () => {
    const synced = await syncMaxHealth("user-1", profile(), [healthGear(15)]);
    expect(synced).toEqual(profile({ max_health: 115 }));
    expect(writesTo("profiles")).toEqual([
      { op: "update", payload: { max_health: 115, current_health: 80 } },
    ]);
    expect(queriesTo("profiles")[0]).toContainEqual(["eq", "id", "user-1"]);
  });

  it("brings health down with the ceiling when gear comes off", async () => {
    const synced = await syncMaxHealth(
      "user-1",
      profile({ max_health: 115, current_health: 110 }),
      [],
    );
    expect(synced).toMatchObject({ max_health: 100, current_health: 100 });
  });

  it("stores a clamp even when the ceiling itself is right", async () => {
    await syncMaxHealth("user-1", profile({ current_health: 130 }), []);
    expect(writesTo("profiles")[0].payload).toEqual({ max_health: 100, current_health: 100 });
  });

  // A player can null their own health. Clamping that would read as a full heal.
  it("does not touch a profile whose health is not a number", async () => {
    const broken = profile({ current_health: null as unknown as number });
    expect(await syncMaxHealth("user-1", broken, [healthGear(15)])).toBe(broken);
    expect(writesTo("profiles")).toEqual([]);
  });
});
