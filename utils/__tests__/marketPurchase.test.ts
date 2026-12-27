import {
  installSupabaseMock,
  queriesTo,
  setTable,
  setTableError,
  setWriteError,
  writesTo,
} from "@/test/supabaseMock";
import { ownsAll, purchaseItem } from "../marketPurchase";

const item = (overrides: object = {}) => ({
  id: "sword",
  price: 30,
  type: "equippable" as const,
  display_slot: null,
  set_group: null,
  ...overrides,
});

const added = (itemId: string) => ({
  op: "insert",
  payload: { user_id: "user-1", item_master_id: itemId },
});

const achievements = () =>
  writesTo("user_achievements").map((write) => write.payload?.achievement_id);

/** Which filter, if any, a query on a table used. */
const filtersOf = (query: unknown[][], method: string) =>
  query.filter(([name]) => name === method).map(([, ...args]) => args);

beforeEach(() => {
  installSupabaseMock();
  setTable("profiles", [{ energeia_currency: 100 }]);
});

describe("purchaseItem", () => {
  it("adds the item and takes its price from the balance in the database", async () => {
    await purchaseItem("user-1", item());

    expect(writesTo("user_inventory")).toEqual([added("sword")]);
    expect(writesTo("profiles")).toEqual([{ op: "update", payload: { energeia_currency: 70 } }]);
    for (const query of queriesTo("profiles")) {
      expect(filtersOf(query, "eq")).toEqual([["id", "user-1"]]);
    }
  });

  it("lets a player spend their last coin", async () => {
    await purchaseItem("user-1", item({ price: 100 }));
    expect(writesTo("profiles")[0].payload).toEqual({ energeia_currency: 0 });
  });

  it.each([[[{ energeia_currency: 29 }]], [[]]])(
    "writes nothing when the balance does not cover it (%j)",
    async (profiles) => {
      setTable("profiles", profiles);
      await expect(purchaseItem("user-1", item())).rejects.toThrow(
        "Not enough Energeia for this item.",
      );
      expect(writesTo("user_inventory")).toEqual([]);
      expect(writesTo("profiles")).toEqual([]);
    },
  );

  it("writes nothing when the balance cannot be read", async () => {
    setTableError("profiles", new Error("offline"));
    await expect(purchaseItem("user-1", item())).rejects.toThrow("offline");
    expect(writesTo("user_inventory")).toEqual([]);
  });

  it("does not charge for an item that could not be added", async () => {
    setWriteError("user_inventory", new Error("denied"));
    await expect(purchaseItem("user-1", item())).rejects.toThrow("denied");
    expect(writesTo("profiles")).toEqual([]);
  });

  it("reports a charge that failed, and grants nothing for it", async () => {
    setWriteError("profiles", new Error("denied"));
    await expect(purchaseItem("user-1", item())).rejects.toThrow("denied");
    expect(achievements()).toEqual([]);
  });
});

describe("buying a stage of a character set", () => {
  const stage = item({ id: "stage-2", display_slot: "character_set", set_group: "monk-base" });

  it("replaces the stage already owned", async () => {
    setTable("items_master", (query) =>
      query.some(([, column]) => column === "set_group") ? [{ id: "stage-1" }] : [],
    );
    setTable("user_inventory", [{ id: "row-1" }]);

    await purchaseItem("user-1", stage);

    expect(writesTo("user_inventory")).toEqual([
      { op: "update", payload: { item_master_id: "stage-2" } },
    ]);
    const [lookup, update] = queriesTo("user_inventory");
    expect(filtersOf(lookup, "eq")).toEqual([["user_id", "user-1"]]);
    expect(filtersOf(lookup, "in")).toEqual([["item_master_id", ["stage-1"]]]);
    expect(filtersOf(update, "eq")).toEqual([["id", "row-1"]]);
    expect(filtersOf(queriesTo("items_master")[0], "eq")).toEqual([["set_group", "monk-base"]]);
  });

  it("adds a row for the first stage", async () => {
    await purchaseItem("user-1", stage);
    expect(writesTo("user_inventory")).toEqual([added("stage-2")]);
  });

  it("adds a row for a set item that names no group", async () => {
    setTable("user_inventory", [{ id: "row-1" }]);
    await purchaseItem("user-1", item({ display_slot: "character_set" }));
    expect(writesTo("user_inventory")).toEqual([added("sword")]);
  });

  it("does not treat a grouped item in another slot as a stage", async () => {
    setTable("user_inventory", [{ id: "row-1" }]);
    await purchaseItem("user-1", item({ display_slot: "wall", set_group: "monk-base" }));
    expect(writesTo("user_inventory")).toEqual([added("sword")]);
  });
});

describe("buying a room background", () => {
  const background = item({ id: "bg", type: "consumable", display_slot: "character_background" });
  const master = (query: unknown[][]) =>
    query.some(([, column]) => column === "image_path") ? [{ id: "default-room" }] : [];

  it("also grants the default room, so there is a way back to it", async () => {
    setTable("items_master", master);
    await purchaseItem("user-1", background);

    expect(writesTo("user_inventory")).toEqual([added("bg"), added("default-room")]);
    expect(filtersOf(queriesTo("items_master").at(-1)!, "eq")).toEqual([["image_path", "bg-grey"]]);
    expect(filtersOf(queriesTo("user_inventory").at(-2)!, "eq")).toEqual([
      ["user_id", "user-1"],
      ["item_master_id", "default-room"],
    ]);
  });

  it("does not grant the default room twice", async () => {
    setTable("items_master", master);
    setTable("user_inventory", [{ id: "row", item_master_id: "default-room" }]);
    await purchaseItem("user-1", background);
    expect(writesTo("user_inventory")).toEqual([added("bg")]);
  });

  it("goes through when there is no default room to grant", async () => {
    await purchaseItem("user-1", background);
    expect(writesTo("user_inventory")).toEqual([added("bg")]);
  });

  it("grants no room with any other purchase", async () => {
    setTable("items_master", master);
    await purchaseItem("user-1", item());
    expect(writesTo("user_inventory")).toEqual([added("sword")]);
  });
});

describe("purchase achievements", () => {
  /** Answers each collection query by the filter that defines the collection. */
  const collections = (byFilter: Record<string, string[]>) =>
    setTable("items_master", (query) => {
      const [, filter] = query;
      return (byFilter[filter.slice(0, 3).join(" ")] ?? ["never-owned"]).map((id) => ({ id }));
    });

  it("grants the first equippable and the first icon", async () => {
    await purchaseItem("user-1", item({ display_slot: "wall" }));
    expect(achievements()).toEqual(["first_weapon", "first_icon"]);
  });

  it("grants neither for a plain consumable", async () => {
    await purchaseItem("user-1", item({ type: "consumable" }));
    expect(achievements()).toEqual([]);
  });

  it.each([
    ["all_icons", "eq display_slot wall"],
    ["all_items", "eq is_in_market true"],
    ["all_winter_gear", "eq season Winter (Dec–Feb)"],
    ["all_spring_gear", "eq season Spring (Mar–May)"],
    ["all_summer_gear", "eq season Summer (Jun–Aug)"],
    ["all_autumn_gear", "eq season Autumn (Sep–Nov)"],
    ["all_year_gear", "not season is"],
  ])("grants %s once that collection is complete", async (achievement, filter) => {
    setTable("user_inventory", [{ item_master_id: "shield" }]);
    collections({ [filter]: ["shield", "sword"] });

    await purchaseItem("user-1", item({ type: "consumable" }));
    expect(achievements()).toEqual([achievement]);
  });

  it("checks only this player's inventory", async () => {
    await purchaseItem("user-1", item());
    expect(filtersOf(queriesTo("user_inventory").at(-1)!, "eq")).toEqual([["user_id", "user-1"]]);
  });
});

describe("ownsAll", () => {
  const owned = new Set(["a", "b"]);

  it("needs every item", () => {
    expect(ownsAll([{ id: "a" }, { id: "b" }], owned)).toBe(true);
    expect(ownsAll([{ id: "a" }, { id: "c" }], owned)).toBe(false);
  });

  it("does not count an empty or unread collection as complete", () => {
    expect(ownsAll([], owned)).toBe(false);
    expect(ownsAll(null, owned)).toBe(false);
  });
});

it("grants no achievements without a player to grant them to", async () => {
  await purchaseItem(null, item());
  expect(achievements()).toEqual([]);
});
