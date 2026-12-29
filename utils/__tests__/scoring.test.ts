import {
  HABIT_BUFF,
  NO_GEAR,
  anniversaryAchievements,
  applyStatChange,
  isBuffActive,
  periodStart,
  scoreAchievements,
  statChange,
  streakAfter,
  withBuff,
  type ScoredProfile,
} from "../scoring";

const profile = (overrides: Partial<ScoredProfile> = {}): ScoredProfile => ({
  current_health: 80,
  max_health: 100,
  base_max_health: 100,
  current_energeia: 40,
  level: 1,
  energeia_currency: 10,
  player_class: "Fighter",
  ...overrides,
});

describe("periodStart", () => {
  const wednesday = new Date(2026, 3, 15, 22, 30);

  it("is today for a daily habit, and for a frequency it does not know", () => {
    expect(periodStart("Daily", wednesday)).toBe("2026-04-15");
    expect(periodStart("Fortnightly", wednesday)).toBe("2026-04-15");
  });

  it("is Monday for a weekly habit", () => {
    expect(periodStart("Weekly", wednesday)).toBe("2026-04-13");
    expect(periodStart("Weekly", new Date(2026, 3, 13))).toBe("2026-04-13");
  });

  it("treats Sunday as the end of the week, not the start of one", () => {
    expect(periodStart("Weekly", new Date(2026, 3, 19))).toBe("2026-04-13");
  });

  it("reaches back into the month before when the week does", () => {
    expect(periodStart("Weekly", new Date(2026, 3, 1))).toBe("2026-03-30");
  });

  it("is the first for a monthly habit", () => {
    expect(periodStart("Monthly", wednesday)).toBe("2026-04-01");
  });
});

describe("streakAfter", () => {
  it("adds one for the first positive press of the period, and none after", () => {
    expect(streakAfter("up", 4, false)).toBe(5);
    expect(streakAfter("up", 4, true)).toBe(4);
  });

  it("takes one for a negative press, stopping at broken", () => {
    expect(streakAfter("down", 4, false)).toBe(3);
    expect(streakAfter("down", 0, false)).toBe(-1);
    expect(streakAfter("down", -1, false)).toBe(-1);
  });
});

describe("statChange", () => {
  it.each([
    [1, 1],
    [5, 3],
    [10, 5],
    // Only the three tiers the picker offers pay more than the minimum.
    [7, 1],
    // Out of range clamps to the nearest end.
    [0, 1],
    [12, 5],
  ])("rewards difficulty %i with %i", (difficulty, energeia) => {
    expect(statChange(difficulty, "up", 0)).toEqual({ health: 0, energeia });
  });

  it.each([
    [-1, 5],
    [0, 5],
    [1, 6],
    [6, 6],
    [7, 7],
  ])("adds the streak bonus at streak %i", (streak, energeia) => {
    expect(statChange(10, "up", streak).energeia).toBe(energeia);
  });

  it.each([
    [-1, -9, -6],
    [0, -8, -5],
    [1, -6, -4],
    [6, -6, -4],
    [7, -4, -3],
  ])("softens the penalty at streak %i", (streak, health, energeia) => {
    expect(statChange(10, "down", streak)).toEqual({ health, energeia });
  });

  it("scales the penalty with difficulty up to 5 and no further", () => {
    expect(statChange(1, "down", 0).energeia).toBe(-1);
    expect(statChange(4, "down", 0).energeia).toBe(-4);
    expect(statChange(9, "down", 0).energeia).toBe(-5);
  });
});

describe("applyStatChange, on a penalty", () => {
  it("takes health and energeia, and leaves level and wallet alone", () => {
    expect(applyStatChange(profile(), { health: -8, energeia: -5 }, NO_GEAR)).toEqual({
      current_health: 72,
      current_energeia: 35,
      level: 1,
      energeia_currency: 10,
    });
  });

  it("floors both at zero, so no level is ever lost", () => {
    const weak = profile({ current_health: 3, current_energeia: 2, level: 4 });
    expect(applyStatChange(weak, { health: -8, energeia: -5 }, NO_GEAR)).toMatchObject({
      current_health: 0,
      current_energeia: 0,
      level: 4,
    });
  });

  it("pulls health that is over the ceiling back under it", () => {
    const over = profile({ current_health: 200 });
    expect(applyStatChange(over, { health: -8, energeia: -5 }, NO_GEAR).current_health).toBe(100);
  });
});

describe("applyStatChange, on a reward", () => {
  const change = { health: 0, energeia: 5 };

  it("pays the bar and the wallet, without healing", () => {
    expect(applyStatChange(profile(), change, NO_GEAR)).toEqual({
      current_health: 80,
      current_energeia: 45,
      level: 1,
      energeia_currency: 15,
    });
  });

  it("adds each gear bonus to its own number", () => {
    const gear = { energeia: 3, health: 0, currency: 20 };
    expect(applyStatChange(profile(), change, gear)).toMatchObject({
      current_energeia: 48,
      energeia_currency: 35,
    });
  });

  it("gives monks a tenth more energeia, and nobles a tenth more coin", () => {
    const earned = { health: 0, energeia: 20 };
    const after = (player_class: string | null) =>
      applyStatChange(profile({ player_class }), earned, NO_GEAR);

    expect(after("Monk")).toMatchObject({ current_energeia: 62, energeia_currency: 30 });
    expect(after("Noble")).toMatchObject({ current_energeia: 60, energeia_currency: 32 });
    expect(after("Fighter")).toMatchObject({ current_energeia: 60, energeia_currency: 30 });
    expect(after(null)).toMatchObject({ current_energeia: 60, energeia_currency: 30 });
  });

  it("does not count gear toward the class bonus", () => {
    const gear = { energeia: 50, health: 0, currency: 0 };
    const monk = profile({ player_class: "monk", current_energeia: 0 });
    // 5 earned, 1 for the class, 50 from gear.
    expect(applyStatChange(monk, change, gear).current_energeia).toBe(56);
  });

  it("holds health to the ceiling", () => {
    const over = profile({ current_health: 200 });
    expect(applyStatChange(over, change, NO_GEAR).current_health).toBe(100);
  });

  it("grows max health and heals to it on a level up", () => {
    expect(applyStatChange(profile({ current_energeia: 95 }), change, NO_GEAR)).toEqual({
      current_health: 105,
      base_max_health: 105,
      max_health: 105,
      current_energeia: 0,
      level: 2,
      energeia_currency: 15,
    });
  });

  it("banks the gear's health in the base, and adds it once on top", () => {
    const gear = { energeia: 0, health: 10, currency: 0 };
    const levelling = profile({ current_energeia: 95, max_health: 110 });
    expect(applyStatChange(levelling, change, gear)).toMatchObject({
      base_max_health: 115,
      max_health: 125,
      current_health: 125,
    });
  });

  it("grows once per level when a reward covers several", () => {
    const gear = { energeia: 220, health: 10, currency: 0 };
    const levelling = profile({ current_energeia: 0, max_health: 110 });
    expect(applyStatChange(levelling, change, gear)).toMatchObject({
      level: 3,
      current_energeia: 5,
      base_max_health: 130,
      max_health: 140,
    });
  });

  it("works the base out from max health when the column is not there yet", () => {
    const gear = { energeia: 0, health: 10, currency: 0 };
    const legacy = profile({ current_energeia: 95, max_health: 130, base_max_health: null });
    expect(applyStatChange(legacy, change, gear)).toMatchObject({
      base_max_health: 135,
      max_health: 145,
    });
  });
});

describe("scoreAchievements", () => {
  it("grants first_task on any positive press", () => {
    expect(scoreAchievements("up", 1, 1)).toEqual(["first_task"]);
  });

  it.each([
    [6, 0],
    [7, 1],
    [29, 1],
    [30, 2],
    [180, 3],
    [365, 4],
  ])("at streak %i has reached %i streak milestones", (streak, count) => {
    const all = ["streak_7", "streak_30", "streak_180", "streak_365"];
    expect(scoreAchievements("up", streak, 1)).toEqual(["first_task", ...all.slice(0, count)]);
  });

  it("grants level milestones in either direction, and streaks only on the way up", () => {
    expect(scoreAchievements("down", 400, 20)).toEqual(["level_10", "level_20"]);
    expect(scoreAchievements("up", 0, 30)).toEqual([
      "first_task",
      "level_10",
      "level_20",
      "level_30",
    ]);
  });
});

describe("anniversaryAchievements", () => {
  const created = "2024-01-01T00:00:00Z";
  it.each([
    ["2024-12-31T00:00:00Z", []],
    ["2025-01-01T12:00:00Z", ["year_1"]],
    ["2026-01-02T00:00:00Z", ["year_1", "year_2"]],
    ["2030-01-01T00:00:00Z", ["year_1", "year_2", "year_3"]],
  ])("by %s has granted %p", (now, granted) => {
    expect(anniversaryAchievements(created, new Date(now))).toEqual(granted);
  });
});

describe("the consumable buff", () => {
  const now = new Date("2026-04-15T12:00:00Z");
  const later = "2026-04-16T12:00:00Z";
  const earlier = "2026-04-14T12:00:00Z";

  it("is active only before its end, and not at the exact end instant", () => {
    expect(isBuffActive(later, now)).toBe(true);
    expect(isBuffActive(earlier, now)).toBe(false);
    expect(isBuffActive(now.toISOString(), now)).toBe(false);
  });

  it("is inactive when there is no end time", () => {
    expect(isBuffActive(null, now)).toBe(false);
    expect(isBuffActive(undefined, now)).toBe(false);
  });

  it("adds one energeia and one coin to gear while active", () => {
    const gear = { energeia: 2, health: 5, currency: 3 };
    expect(withBuff(gear, later, now)).toEqual({
      energeia: 2 + HABIT_BUFF,
      health: 5,
      currency: 3 + HABIT_BUFF,
    });
  });

  it("leaves gear alone once expired", () => {
    const gear = { energeia: 2, health: 5, currency: 3 };
    expect(withBuff(gear, earlier, now)).toBe(gear);
  });

  it("does not multiply the class bonus, which is worked out before gear", () => {
    const after = applyStatChange(
      profile({ player_class: "Monk", current_energeia: 0, energeia_currency: 10 }),
      { health: 0, energeia: 10 },
      withBuff(NO_GEAR, later, now),
    );
    // Energeia: 10 earned, plus a monk's 1 (a tenth of the 10 earned), plus the buff's 1.
    expect(after.current_energeia).toBe(12);
    // Coin: 10 starting, plus the 10 earned, plus the buff's 1. No class bonus for a monk.
    expect(after.energeia_currency).toBe(21);
  });
});
