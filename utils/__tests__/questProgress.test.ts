import {
  describeQuest,
  indexByQuest,
  isQuestLocked,
  type Quest,
  type QuestProgress,
} from "../questProgress";

const quest = (overrides: Partial<Quest> = {}): Quest => ({
  id: 1,
  title: "The Desert",
  intro_text: "intro",
  completion_text: "done",
  part_number: 1,
  required_items_count: 40,
  required_item_name: "Beads",
  quest_image: null,
  quest_type: "collection",
  boss_difficulty: null,
  ...overrides,
});

const progress = (overrides: Partial<QuestProgress> = {}): QuestProgress => ({
  id: "p1",
  story_id: 1,
  current_count: 10,
  is_completed: false,
  ...overrides,
});

describe("describeQuest", () => {
  it("counts a collection quest by item name", () => {
    expect(describeQuest(quest(), progress())).toEqual({
      isCompleted: false,
      ratio: 0.25,
      text: "10/40 Beads",
      barColor: "#2ECC71",
    });
  });

  it("counts a fight in damage dealt, on a red bar", () => {
    expect(describeQuest(quest({ quest_type: "fight" }), progress())).toEqual({
      isCompleted: false,
      ratio: 0.25,
      text: "⚔️ 10/40 HP dealt",
      barColor: "#E74C3C",
    });
  });

  it("never shows a count past the goal", () => {
    expect(describeQuest(quest(), progress({ current_count: 44 })).text).toBe("40/40 Beads");
  });

  it("starts at zero with no progress row", () => {
    const status = describeQuest(quest(), undefined);
    expect(status.text).toBe("0/40 Beads");
    expect(status.ratio).toBe(0);
    expect(status.isCompleted).toBe(false);
  });

  it("does not divide by a goal of zero", () => {
    expect(describeQuest(quest({ required_items_count: 0 }), progress()).ratio).toBe(0);
  });

  it("shows a full blue bar when complete, whatever the count says", () => {
    const done = progress({ is_completed: true, current_count: 3 });
    expect(describeQuest(quest(), done)).toEqual({
      isCompleted: true,
      ratio: 1,
      text: "✅ Complete!",
      barColor: "#3498DB",
    });
  });
});

describe("isQuestLocked", () => {
  const quests = [quest({ id: 1 }), quest({ id: 2 }), quest({ id: 3 })];

  it("never locks the first part", () => {
    expect(isQuestLocked(quests, 0, {})).toBe(false);
  });

  it("locks a part until the one before it is complete", () => {
    expect(isQuestLocked(quests, 1, {})).toBe(true);
    expect(isQuestLocked(quests, 1, { 1: progress() })).toBe(true);
    expect(isQuestLocked(quests, 1, { 1: progress({ is_completed: true }) })).toBe(false);
  });

  it("looks only at the part directly before", () => {
    expect(isQuestLocked(quests, 2, { 1: progress({ is_completed: true }) })).toBe(true);
  });
});

describe("indexByQuest", () => {
  it("keys rows by the quest they belong to", () => {
    const row = progress({ story_id: 7 });
    expect(indexByQuest([row])).toEqual({ 7: row });
  });

  it("is empty when the read returned nothing", () => {
    expect(indexByQuest(null)).toEqual({});
  });
});
