import { BACKGROUND_COLORS, DEFAULT_BG } from "../backgroundColors";
import { EMPTY_LOADOUT, deriveLoadout, type EquippedRow } from "../loadout";
import { resolveCharacterSetImage } from "../resolveItemImage";

const PROJECT_URL = "https://project.supabase.co";
const STORAGE = `${PROJECT_URL}/storage/v1/object/public`;
const originalProjectUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;

beforeAll(() => {
  process.env.EXPO_PUBLIC_SUPABASE_URL = PROJECT_URL;
});

afterAll(() => {
  if (originalProjectUrl === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL;
  else process.env.EXPO_PUBLIC_SUPABASE_URL = originalProjectUrl;
});

const TODAY = "2026-04-15";

/** An equipped row whose image is its own id, so results name the row. */
const worn = (
  id: string,
  display_slot: string | null,
  item: Partial<NonNullable<EquippedRow["item"]>> = {},
  overrides: Partial<EquippedRow> = {},
): EquippedRow => ({
  id,
  item: { image_path: `${STORAGE}/${id}`, type: "equippable", display_slot, ...item },
  ...overrides,
});

const image = (id: string) => ({ uri: `${STORAGE}/${id}` });

describe("deriveLoadout", () => {
  it("is empty with nothing equipped", () => {
    expect(deriveLoadout([], TODAY)).toEqual(EMPTY_LOADOUT);
    expect(EMPTY_LOADOUT.characterBgColors).toEqual(DEFAULT_BG);
  });

  // The order is not cosmetic: a crown drawn behind a head is a bug.
  it("layers sprites from body to head, whatever order they were equipped in", () => {
    const rows = [
      worn("head", "character_head"),
      worn("shield", "character_shield"),
      worn("hand", "character_hand"),
      worn("neck", "character_neck"),
      worn("body", "character_body"),
    ];
    expect(deriveLoadout(rows, TODAY).equippedOverlays).toEqual(
      ["body", "neck", "hand", "shield", "head"].map(image),
    );
  });

  it("draws unslotted equippables on the sprite, at the back, and nothing else unslotted", () => {
    const rows = [
      worn("neck", "character_neck"),
      worn("loose", null),
      worn("potion", null, { type: "consumable" }),
      { id: "gone", item: null },
    ];
    expect(deriveLoadout(rows, TODAY).equippedOverlays).toEqual(["loose", "neck"].map(image));
  });

  it("sends room items to their own place and never onto the sprite", () => {
    const rows = [worn("icon", "wall"), worn("rug", "floor"), worn("censer", "hand")];
    expect(deriveLoadout(rows, TODAY)).toMatchObject({
      equippedOverlays: [],
      wallItems: [image("icon")],
      floorItems: [image("rug")],
      handItems: [image("censer")],
    });
  });

  it("replaces the base sprite with a character set", () => {
    const rows = [worn("set", "character_set", { image_path: "nun-girl-base-1" })];
    const loadout = deriveLoadout(rows, TODAY);
    expect(loadout.equippedCharacterSet).toBe(resolveCharacterSetImage("nun-girl-base-1"));
    expect(loadout.equippedCharacterSet).not.toBeNull();
    expect(loadout.equippedOverlays).toEqual([]);
  });

  it("colors the room, and falls back for a background this build lacks", () => {
    const room = (image_path: string) =>
      deriveLoadout([worn("bg", "character_background", { image_path })], TODAY);
    expect(room("bg-spring").characterBgColors).toEqual(BACKGROUND_COLORS["bg-spring"]);
    expect(room("bg-spring").equippedOverlays).toEqual([]);
    expect(room("bg-unknown").characterBgColors).toEqual(DEFAULT_BG);
  });
});

describe("the animal companion", () => {
  const companion = (overrides: Partial<EquippedRow>, default_pet_name: string | null = "Henry") =>
    deriveLoadout([worn("pet", "animal", { default_pet_name }, overrides)], TODAY);

  it("carries its image and inventory row, off the sprite", () => {
    expect(companion({})).toMatchObject({
      animalCompanion: image("pet"),
      animalInventoryId: "pet",
      petName: "Henry",
      petTappedToday: false,
      equippedOverlays: [],
    });
  });

  it("goes by the name the player gave it", () => {
    expect(companion({ pet_name: "Rex" }).petName).toBe("Rex");
  });

  it("has no name at all when nobody has named it", () => {
    expect(companion({}, null).petName).toBeNull();
  });

  it("counts as tapped only when the last tap was today", () => {
    expect(companion({ last_pet_tap_date: TODAY }).petTappedToday).toBe(true);
    expect(companion({ last_pet_tap_date: "2026-04-14" }).petTappedToday).toBe(false);
  });
});
