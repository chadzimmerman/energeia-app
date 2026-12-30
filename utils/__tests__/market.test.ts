import {
  classForFilter,
  maxStageByGroup,
  ownedStageKeys,
  prerequisiteGroups,
  sectionCharacterSets,
  sectionItems,
  stageLock,
  type ItemRow,
  type StageProgress,
} from "../market";
import { resolveCharacterSetImage, resolveItemImage } from "../resolveItemImage";

const PROJECT_URL = "https://project.supabase.co";
const IMAGE_URL = `${PROJECT_URL}/storage/v1/object/public/img.png`;
const originalProjectUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;

beforeAll(() => {
  process.env.EXPO_PUBLIC_SUPABASE_URL = PROJECT_URL;
});

afterAll(() => {
  if (originalProjectUrl === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL;
  else process.env.EXPO_PUBLIC_SUPABASE_URL = originalProjectUrl;
});

const row = (id: string, overrides: Partial<ItemRow> = {}): ItemRow => ({
  id,
  name: `Item ${id}`,
  image_path: null,
  base_energeia_cost: 50,
  type: "equippable",
  display_slot: null,
  flavor_text: null,
  description: null,
  season: null,
  hidden_stat_type: "health",
  hidden_buff_value: 5,
  set_group: null,
  stage_order: null,
  prerequisite_set_group: null,
  ...overrides,
});

const stage = (group: string, order: number, overrides: Partial<ItemRow> = {}) =>
  row(`${group}-${order}`, { set_group: group, stage_order: order, ...overrides });

const progress = (overrides: Partial<StageProgress> = {}): StageProgress => ({
  ownedKeys: new Set(),
  maxOwned: {},
  prerequisiteMax: {},
  ...overrides,
});

const ids = (items: { id: string }[]) => items.map((item) => item.id);

describe("classForFilter", () => {
  it("lowercases the class", () => {
    expect(classForFilter("Monk")).toBe("monk");
  });

  // The value goes into a PostgREST filter string, and the player can write it.
  it("strips anything that could be read as filter syntax", () => {
    expect(classForFilter("monk,is_in_market.eq.false")).toBe("monkisinmarketeqfalse");
    expect(classForFilter("mo)nk(")).toBe("monk");
  });

  it("is null when nothing usable is left", () => {
    expect(classForFilter(null)).toBeNull();
    expect(classForFilter("")).toBeNull();
    expect(classForFilter(",.()")).toBeNull();
  });
});

describe("maxStageByGroup", () => {
  it("keeps the highest stage in each group, in any order", () => {
    const rows = [stage("a", 2), stage("a", 3), stage("a", 1), stage("b", 1)];
    expect(maxStageByGroup(rows)).toEqual({ a: 3, b: 1 });
  });

  it("skips rows with no item, group or stage", () => {
    expect(maxStageByGroup([null, undefined, row("x"), row("y", { set_group: "a" })])).toEqual({});
  });
});

describe("ownedStageKeys", () => {
  it("names each owned stage by group, skipping items outside a set", () => {
    expect(ownedStageKeys([stage("a", 2), row("x"), null])).toEqual(new Set(["a:2"]));
  });
});

describe("prerequisiteGroups", () => {
  it("lists each needed group once", () => {
    const needsBase = { prerequisite_set_group: "base" };
    expect(
      prerequisiteGroups([stage("a", 1, needsBase), stage("a", 2, needsBase), row("x")]),
    ).toEqual(["base"]);
  });
});

describe("stageLock", () => {
  const open = { isLocked: false, lockedReason: null };

  it("leaves the first stage open", () => {
    expect(stageLock(stage("a", 1), progress())).toEqual(open);
  });

  it("holds the second stage until the first is owned", () => {
    expect(stageLock(stage("a", 2), progress()).lockedReason).toBe("Purchase Stage 1 first");
    expect(stageLock(stage("a", 2), progress({ ownedKeys: new Set(["a:1"]) }))).toEqual(open);
  });

  it("opens a stage only once the one before it is owned", () => {
    expect(stageLock(stage("a", 3), progress({ ownedKeys: new Set(["a:1", "b:2"]) }))).toEqual({
      isLocked: true,
      lockedReason: "Purchase Stage 2 first",
    });
    expect(stageLock(stage("a", 3), progress({ ownedKeys: new Set(["a:2"]) }))).toEqual(open);
  });

  it("holds a set until its prerequisite is finished", () => {
    const item = stage("a", 1, { prerequisite_set_group: "base" });
    expect(
      stageLock(item, progress({ prerequisiteMax: { base: 3 }, maxOwned: { base: 2 } })),
    ).toEqual({
      isLocked: true,
      lockedReason: "Complete the base class progression first (stage 2/3)",
    });
    expect(stageLock(item, progress({ prerequisiteMax: { base: 3 } })).lockedReason).toMatch("0/3");
    expect(
      stageLock(item, progress({ prerequisiteMax: { base: 3 }, maxOwned: { base: 3 } })),
    ).toEqual(open);
  });

  it("does not hold a set on a prerequisite that has no stages", () => {
    expect(stageLock(stage("a", 1, { prerequisite_set_group: "gone" }), progress())).toEqual(open);
  });
});

describe("buffHours on market items", () => {
  it("carries the buff duration through, and null when there is none", () => {
    const player = { ownedIds: [], level: 1 };
    const [timed] = sectionItems([row("candle", { buff_hours: 24 })], player, "spring").regular;
    const [plain] = sectionItems([row("bread")], player, "spring").regular;
    expect(timed.buffHours).toBe(24);
    expect(plain.buffHours).toBeNull();
  });
});

describe("sectionItems", () => {
  const player = { ownedIds: ["owned"], level: 5 };
  const spring = "Spring (Mar–May)";
  const winter = "Winter (Dec–Feb)";

  it("puts each item in the section its season and subscription call for", () => {
    const rows = [
      row("plain"),
      row("spring", { season: spring }),
      row("winter", { season: winter }),
      row("sub", { is_subscriber_only: true }),
      row("springSub", { season: spring, is_subscriber_only: true }),
    ];
    const sections = sectionItems(rows, player, "spring");

    expect(ids(sections.regular)).toEqual(["plain"]);
    expect(ids(sections.seasonal)).toEqual(["spring"]);
    expect(ids(sections.subscriber)).toEqual(["winter", "sub", "springSub"]);
  });

  it("marks out-of-season items as for subscribers", () => {
    const [item] = sectionItems([row("w", { season: winter })], player, "spring").subscriber;
    expect(item.isSubscriberOnly).toBe(true);
  });

  it("hides a unique item once owned, and keeps the rest buyable again", () => {
    const rows = [row("owned", { is_unique: true }), row("other", { is_unique: true })];
    expect(ids(sectionItems(rows, player, "spring").regular)).toEqual(["other"]);
    expect(ids(sectionItems([row("owned")], player, "spring").regular)).toEqual(["owned"]);
  });

  it("offers the class-reset scroll from level 100", () => {
    const rows = [row("scroll", { image_path: "scroll-of-undoing" })];
    const at = (level: number) => sectionItems(rows, { ownedIds: [], level }, "spring").regular;
    expect(at(99)).toEqual([]);
    expect(ids(at(100))).toEqual(["scroll"]);
  });

  it("holds back room backgrounds", () => {
    const rows = [row("bg", { display_slot: "character_background" })];
    expect(sectionItems(rows, player, "spring").regular).toEqual([]);
  });

  it("carries every column the screen shows, with blanks for missing text", () => {
    const [item] = sectionItems([row("x", { image_path: IMAGE_URL })], player, "spring").regular;
    expect(item).toEqual({
      id: "x",
      name: "Item x",
      imageSource: { uri: IMAGE_URL },
      price: 50,
      isLocked: false,
      lockedReason: null,
      isSubscriberOnly: false,
      type: "equippable",
      display_slot: null,
      image_path: IMAGE_URL,
      flavorText: "",
      description: "",
      season: null,
      hiddenBonus: { stat: "health", buff: 5 },
      buffHours: null,
      set_group: null,
      stage_order: null,
      prerequisite_set_group: null,
    });
  });

  it("keeps the text that is there", () => {
    const rows = [row("x", { flavor_text: "old", description: "long" })];
    expect(sectionItems(rows, player, "spring").regular[0]).toMatchObject({
      flavorText: "old",
      description: "long",
    });
  });
});

describe("sectionCharacterSets", () => {
  it("groups stages, and splits base, seasonal and out-of-season sets", () => {
    const rows = [
      stage("monk-base", 1),
      stage("monk-spring", 1, { season: "spring" }),
      stage("monk-spring", 2, { season: "spring" }),
      stage("monk-winter", 1, { season: "winter" }),
    ];
    const sections = sectionCharacterSets(rows, progress(), "spring");

    expect(sections.base.map((g) => g.setGroup)).toEqual(["monk-base"]);
    expect(sections.seasonal.map((g) => g.setGroup)).toEqual(["monk-spring"]);
    expect(ids(sections.seasonal[0].items)).toEqual(["monk-spring-1", "monk-spring-2"]);
    expect(sections.subscriber.map((g) => g.setGroup)).toEqual(["monk-winter"]);
  });

  it("reads the season from either spelling the data uses", () => {
    const rows = [stage("a", 1, { season: "Spring (Mar–May)" })];
    expect(sectionCharacterSets(rows, progress(), "spring").seasonal).toHaveLength(1);
  });

  it("never shows a base set as seasonal", () => {
    const rows = [stage("monk-base", 1, { season: "spring" })];
    const sections = sectionCharacterSets(rows, progress(), "spring");
    expect(sections.seasonal).toEqual([]);
    expect(sections.subscriber).toEqual([]);
    expect(sections.base[0]).toMatchObject({ isBaseClass: true, season: "spring" });
  });

  it("locks everything out of season to subscribers", () => {
    const rows = [stage("a", 1, { season: "winter" }), stage("b", 1)];
    const { subscriber } = sectionCharacterSets(rows, progress(), "spring");
    expect(subscriber).toHaveLength(2);
    expect(subscriber[0].items[0]).toMatchObject({
      isLocked: true,
      isSubscriberOnly: true,
      lockedReason: "Subscribers only",
    });
  });

  it("hides stages the player has passed, and locks the ones too far ahead", () => {
    const rows = [1, 2, 3].map((order) => stage("a", order, { season: "spring" }));
    const owned = progress({ ownedKeys: new Set(["a:1"]), maxOwned: { a: 1 } });
    const [group] = sectionCharacterSets(rows, owned, "spring").seasonal;

    expect(group.items.map((item) => [item.id, item.isLocked])).toEqual([
      ["a-2", false],
      ["a-3", true],
    ]);
  });

  it("drops rows with no group or no stage", () => {
    const rows = [row("noGroup", { stage_order: 1 }), row("noStage", { set_group: "a" })];
    expect(sectionCharacterSets(rows, progress(), "spring")).toEqual({
      base: [],
      seasonal: [],
      subscriber: [],
    });
  });

  it("shows the full portrait, or the item placeholder for a key it lacks", () => {
    const rows = [
      stage("a", 1, { season: "spring", image_path: "nun-girl-base-1" }),
      stage("b", 1, { season: "spring", image_path: IMAGE_URL }),
    ];
    const { seasonal } = sectionCharacterSets(rows, progress(), "spring");
    expect(seasonal[0].items[0].imageSource).toBe(resolveCharacterSetImage("nun-girl-base-1"));
    expect(seasonal[1].items[0].imageSource).toEqual(resolveItemImage(IMAGE_URL));
  });
});
