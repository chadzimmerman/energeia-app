import {
  canWear,
  genderFromCharacterPath,
  normalizeClass,
  wearerFromProfile,
  wearerTitle,
} from "../playerIdentity";

describe("genderFromCharacterPath", () => {
  it.each([
    ["fighter_female", "female"],
    ["fighter_male", "male"],
    // "female" only counts as the last segment.
    ["female_fighter", "male"],
    ["", "male"],
    [null, "male"],
    [undefined, "male"],
  ])("reads %p as %s", (path, gender) => {
    expect(genderFromCharacterPath(path)).toBe(gender);
  });
});

describe("normalizeClass", () => {
  it("lowercases the class, because profiles and items disagree on case", () => {
    expect(normalizeClass("Monk")).toBe("monk");
  });

  it("is null when no class is chosen", () => {
    expect(normalizeClass(null)).toBeNull();
    expect(normalizeClass(undefined)).toBeNull();
  });
});

describe("wearerFromProfile", () => {
  it("reads both limits from the profile", () => {
    expect(
      wearerFromProfile({ player_class: "Monk", character_image_path: "monk_female" }),
    ).toEqual({ playerClass: "monk", gender: "female" });
  });

  it("survives a profile that has not loaded", () => {
    expect(wearerFromProfile(null)).toEqual({ playerClass: null, gender: "male" });
  });
});

describe("canWear", () => {
  const nun = { playerClass: "monk", gender: "female" } as const;

  it("allows an item with no limits", () => {
    expect(canWear(null, null, nun)).toBe(true);
  });

  it("holds the player to the class", () => {
    expect(canWear("monk", null, nun)).toBe(true);
    expect(canWear("fighter", null, nun)).toBe(false);
  });

  it("holds the player to the gender", () => {
    expect(canWear(null, "female", nun)).toBe(true);
    expect(canWear(null, "male", nun)).toBe(false);
  });

  it("needs both when both are set", () => {
    expect(canWear("monk", "female", nun)).toBe(true);
    expect(canWear("monk", "male", nun)).toBe(false);
    expect(canWear("fighter", "female", nun)).toBe(false);
  });

  it("does not hold a player between classes to a class limit", () => {
    const undecided = { playerClass: null, gender: "female" } as const;
    expect(canWear("fighter", null, undecided)).toBe(true);
    expect(canWear("fighter", "male", undecided)).toBe(false);
  });
});

describe("wearerTitle", () => {
  it.each([
    ["monk", "female", "Nun"],
    ["Monk", "female", "Nun"],
    ["monk", "male", "Monk"],
    ["monk", null, "Monk"],
    ["fighter", "female", "Fighter"],
    [null, "female", "this class"],
  ])("names %p, %p as %s", (cls, gender, title) => {
    expect(wearerTitle(cls, gender)).toBe(title);
  });
});
