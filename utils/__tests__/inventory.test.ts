import {
  bonusCaption,
  consumableEffect,
  groupInventory,
  isWearable,
  itemsToSwapOut,
  sortForWearer,
  type InventoryMasterRow,
  type InventoryRow,
  type Item,
} from "../inventory";

const row = (
  id: string,
  master: Partial<InventoryMasterRow> = {},
  overrides: Partial<InventoryRow> = {},
): InventoryRow => ({
  id,
  is_equipped: null,
  is_locked: null,
  item: {
    id: `master-${id}`,
    name: `Item ${id}`,
    flavor_text: "flavor",
    description: "description",
    base_energeia_cost: 40,
    type: "equippable",
    image_path: null,
    display_slot: null,
    is_quest_reward: null,
    hidden_stat_type: "health",
    hidden_buff_value: 5,
    required_class: null,
    gender: null,
    ...master,
  },
  ...overrides,
});

const image = { uri: "img" };
const group = (rows: InventoryRow[]) => groupInventory(rows, () => image);
const item = (id: string, overrides: Partial<Item> = {}): Item => ({
  ...group([row(id)])[0],
  ...overrides,
});
const ids = (items: Item[]) => items.map((i) => i.id);

const nun = { playerClass: "monk", gender: "female" } as const;

describe("groupInventory", () => {
  it("stacks consumables of one kind onto the first row", () => {
    const potion = { id: "potion", type: "consumable" as const };
    const items = group([row("1", potion), row("2"), row("3", potion)]);
    expect(items.map((i) => [i.id, i.quantity])).toEqual([
      ["1", 2],
      ["2", 1],
    ]);
  });

  it("keeps two of the same equippable apart, so one can be worn", () => {
    const sword = { id: "sword" };
    expect(ids(group([row("1", sword), row("2", sword)]))).toEqual(["1", "2"]);
  });

  it("leaves out animals, room backgrounds and rows whose item is gone", () => {
    const rows = [
      row("1", { type: "animal" }),
      row("2", { display_slot: "character_background" }),
      row("3", {}, { item: null }),
    ];
    expect(group(rows)).toEqual([]);
  });

  it("carries every column the screen shows", () => {
    const master = { required_class: "monk", gender: "female", display_slot: "wall" };
    expect(group([row("1", master)])).toEqual([
      {
        id: "1",
        item_id: "master-1",
        quantity: 1,
        name: "Item 1",
        imageSource: image,
        energeiaNumber: 40,
        type: "equippable",
        display_slot: "wall",
        image_path: null,
        is_quest_reward: false,
        is_equipped: false,
        isLocked: false,
        isUsable: true,
        flavorText: "flavor",
        description: "description",
        requiredClass: "monk",
        requiredGender: "female",
        hiddenBonus: { stat: "health", buff: 5 },
        buffHours: null,
      },
    ]);
  });

  it("keeps the flags that are set", () => {
    const [worn] = group([
      row("1", { is_quest_reward: true }, { is_equipped: true, is_locked: true }),
    ]);
    expect(worn).toMatchObject({ is_quest_reward: true, is_equipped: true, isLocked: true });
  });

  it("asks for each item's own image", () => {
    const imageFor = (master: InventoryMasterRow) => ({ uri: master.id });
    expect(groupInventory([row("1")], imageFor)[0].imageSource).toEqual({ uri: "master-1" });
  });
});

describe("sortForWearer", () => {
  it("puts worn items first and unusable ones last, keeping order within each", () => {
    const items = [
      item("other class", { requiredClass: "Fighter" }),
      item("a"),
      item("worn", { is_equipped: true }),
      item("own class", { requiredClass: "Monk" }),
    ];
    const sorted = sortForWearer(items, nun);
    expect(ids(sorted)).toEqual(["worn", "a", "own class", "other class"]);
    expect(sorted.map((i) => i.isUsable)).toEqual([true, true, true, false]);
  });

  it("keeps a worn item on top even when it no longer fits", () => {
    const items = [item("a"), item("worn", { is_equipped: true, requiredGender: "male" })];
    expect(ids(sortForWearer(items, nun))).toEqual(["worn", "a"]);
  });
});

describe("isWearable", () => {
  it("matches the class whatever its case, and the gender", () => {
    expect(isWearable(item("a", { requiredClass: "MONK" }), nun)).toBe(true);
    expect(isWearable(item("a", { requiredGender: "male" }), nun)).toBe(false);
  });
});

describe("itemsToSwapOut", () => {
  const head = { display_slot: "character_head" };
  const crown = item("crown", { ...head, is_equipped: true });

  it("takes off what is worn in the same sprite slot", () => {
    const bag = [
      crown,
      item("spare", head),
      item("robe", { display_slot: "character_body", is_equipped: true }),
    ];
    expect(ids(itemsToSwapOut(item("hat", head), bag))).toEqual(["crown"]);
  });

  it("never lists the item itself", () => {
    expect(itemsToSwapOut(crown, [crown])).toEqual([]);
  });

  it.each(["wall", null])("allows several at once in slot %p", (display_slot) => {
    const worn = item("worn", { display_slot, is_equipped: true });
    expect(itemsToSwapOut(item("new", { display_slot }), [worn])).toEqual([]);
  });
});

describe("consumableEffect", () => {
  const profile = {
    current_energeia: 90,
    energeia_currency: 10,
    level: 1,
    current_health: 50,
    max_health: 100,
  };

  it("heals up to max health", () => {
    expect(consumableEffect({ stat: "health", buff: 20 }, profile)).toEqual({ current_health: 70 });
    expect(consumableEffect({ stat: "health", buff: 80 }, profile)).toEqual({
      current_health: 100,
    });
  });

  it("pays energeia, levelling up when it covers one", () => {
    expect(consumableEffect({ stat: "energeia", buff: 15 }, profile)).toEqual({
      current_energeia: 5,
      energeia_currency: 25,
      level: 2,
      current_health: 100,
    });
  });

  // Null rather than an empty update, because the caller uses the item up.
  it("does nothing for a stat that is not consumable", () => {
    expect(consumableEffect({ stat: "defense", buff: 5 }, profile)).toBeNull();
    expect(consumableEffect({ stat: "currency", buff: 5 }, profile)).toBeNull();
  });
});

describe("buffHours on inventory items", () => {
  it("carries the buff duration from the master row, and null when there is none", () => {
    const [candle] = groupInventory(
      [row("candle", { type: "consumable", buff_hours: 24 })],
      () => image,
    );
    const [bread] = groupInventory([row("bread", { type: "consumable" })], () => image);
    expect(candle.buffHours).toBe(24);
    expect(bread.buffHours).toBeNull();
  });
});

describe("bonusCaption", () => {
  it("names the hours and the +1/+1 for a timed buff item", () => {
    expect(bonusCaption("consumable", "energeia", 2, "+2 Bonus XP per Habit", 24)).toBe(
      "+1 XP and +1 coin per habit for 24 hours when used",
    );
  });

  it("keeps the instant wording when there is no buff duration", () => {
    expect(bonusCaption("consumable", "health", 15, "+15 Max Health", null)).toBe(
      "+15 Health when used",
    );
  });

  it("says when used for a consumable, which is spent once", () => {
    expect(bonusCaption("consumable", "energeia", 2, "+2 Bonus XP per Habit")).toBe(
      "+2 Energeia when used",
    );
    expect(bonusCaption("consumable", "health", 15, "+15 Max Health")).toBe("+15 Health when used");
  });

  it("keeps when equipped for an equippable item", () => {
    expect(bonusCaption("equippable", "energeia", 3, "+3 Bonus XP per Habit")).toBe(
      "+3 Bonus XP per Habit when equipped",
    );
  });

  it("does not give a timed buff's wording to an equippable with a duration", () => {
    expect(bonusCaption("equippable", "defense", 5, "+5 Defense", 24)).toBe(
      "+5 Defense when equipped",
    );
  });
});
