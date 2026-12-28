import { classQuestKey } from "../classQuestKey";

describe("classQuestKey", () => {
  it.each([
    ["Monk", "monk"],
    ["Fighter", "fighter"],
    ["Noble", "noble"],
    ["Princess", "princess"],
    ["noble", "noble"],
  ])("maps the stored class %s to the quest key %s", (stored, key) => {
    expect(classQuestKey(stored)).toBe(key);
  });

  it("returns null when the player has no class yet", () => {
    expect(classQuestKey(null)).toBeNull();
    expect(classQuestKey(undefined)).toBeNull();
  });

  it("never maps Noble to the old nobleman key", () => {
    expect(classQuestKey("Noble")).not.toBe("nobleman");
  });
});
