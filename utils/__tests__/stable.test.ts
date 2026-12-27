import {
  happinessAfterDecay,
  toStableAnimal,
  type AnimalRow,
  type OwnedAnimalRow,
} from "../stable";

const hen: AnimalRow = {
  id: "hen",
  name: "Hen",
  default_pet_name: "Henry",
  base_energeia_cost: 30,
  flavor_text: "cluck",
  description: "a hen",
  is_permanent: true,
  season: null,
  is_subscriber_only: null,
};

const owned = (overrides: Partial<OwnedAnimalRow> = {}): OwnedAnimalRow => ({
  id: "inv-1",
  item_master_id: "hen",
  is_equipped: true,
  pet_name: "Bob",
  pet_rename_count: 2,
  happiness: 8,
  last_pet_tap_date: null,
  ...overrides,
});

const image = { uri: "hen" };

describe("happinessAfterDecay", () => {
  const after = (happiness: number | null, last_pet_tap_date: string | null) =>
    happinessAfterDecay({ happiness, last_pet_tap_date }, "2026-04-15");

  it("costs nothing for a pet tapped today or yesterday", () => {
    expect(after(8, "2026-04-15")).toBe(8);
    expect(after(8, "2026-04-14")).toBe(8);
  });

  it("costs one for each day missed after that", () => {
    expect(after(8, "2026-04-13")).toBe(7);
    expect(after(8, "2026-04-10")).toBe(4);
  });

  it("stops at zero", () => {
    expect(after(8, "2025-04-15")).toBe(0);
    expect(after(-3, null)).toBe(0);
  });

  it("does not decay a pet that has never been tapped", () => {
    expect(after(8, null)).toBe(8);
  });

  it("starts from five when happiness was never set", () => {
    expect(after(null, "2026-04-12")).toBe(3);
  });

  it("does not add happiness when the clock went backwards", () => {
    expect(after(8, "2026-04-20")).toBe(8);
  });
});

describe("toStableAnimal", () => {
  it("shows an unowned animal with nothing of the player's on it", () => {
    expect(toStableAnimal(hen, undefined, "Spring", image)).toEqual({
      id: "hen",
      name: "Hen",
      defaultPetName: "Henry",
      imageSource: image,
      price: 30,
      flavorText: "cluck",
      description: "a hen",
      isSeasonal: false,
      season: null,
      isSubscriberOnly: false,
      inventoryId: null,
      isEquipped: false,
      happiness: 5,
      customPetName: null,
      renameCount: 0,
    });
  });

  it("carries the player's own row on an owned one", () => {
    expect(toStableAnimal(hen, owned(), "Spring", image)).toMatchObject({
      inventoryId: "inv-1",
      isEquipped: true,
      happiness: 8,
      customPetName: "Bob",
      renameCount: 2,
    });
  });

  it("fills in columns an old row does not have", () => {
    const old = owned({ is_equipped: null, happiness: null, pet_rename_count: null });
    expect(toStableAnimal(hen, old, "Spring", image)).toMatchObject({
      isEquipped: false,
      happiness: 5,
      renameCount: 0,
    });
  });

  it("falls back to the species when there is no default pet name", () => {
    const unnamed = { ...hen, default_pet_name: null };
    expect(toStableAnimal(unnamed, undefined, "Spring", image).defaultPetName).toBe("Hen");
  });

  it.each([
    ["in season", { is_permanent: false, season: "Spring (Mar–May)" }, true, false],
    ["out of season", { is_permanent: false, season: "Winter (Dec–Feb)" }, true, true],
    ["seasonal with no season named", { is_permanent: false, season: null }, true, false],
    ["permanent with a season named", { season: "Winter (Dec–Feb)" }, false, false],
    ["for subscribers", { is_subscriber_only: true }, false, true],
  ])("sorts an animal that is %s", (_case, overrides, isSeasonal, isSubscriberOnly) => {
    expect(toStableAnimal({ ...hen, ...overrides }, undefined, "Spring", image)).toMatchObject({
      isSeasonal,
      isSubscriberOnly,
    });
  });
});
