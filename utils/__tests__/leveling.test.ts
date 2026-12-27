import { energeiaForLevel, energeiaReward, gainEnergeia } from "../leveling";

describe("energeiaForLevel", () => {
  it("asks 100 at level 1 and 20 more each level", () => {
    expect([1, 2, 10].map(energeiaForLevel)).toEqual([100, 120, 280]);
  });
});

describe("gainEnergeia", () => {
  it("fills the bar without levelling", () => {
    expect(gainEnergeia({ level: 1, energeia: 40 }, 59)).toEqual({ level: 1, energeia: 99 });
  });

  it("levels up on exactly the threshold, with nothing left over", () => {
    expect(gainEnergeia({ level: 1, energeia: 40 }, 60)).toEqual({ level: 2, energeia: 0 });
  });

  it("carries the overflow through several levels", () => {
    // 100 for level 1, 120 for level 2, and 5 left of the 140 level 3 needs.
    expect(gainEnergeia({ level: 1, energeia: 0 }, 225)).toEqual({ level: 3, energeia: 5 });
  });
});

describe("energeiaReward", () => {
  const profile = { current_energeia: 90, energeia_currency: 7, level: 1, max_health: 115 };

  it("pays the bar and the wallet by the same amount", () => {
    expect(energeiaReward(profile, 5)).toEqual({
      current_energeia: 95,
      energeia_currency: 12,
      level: 1,
    });
  });

  it("heals to full on a level up, and only then", () => {
    expect(energeiaReward(profile, 10)).toEqual({
      current_energeia: 0,
      energeia_currency: 17,
      level: 2,
      current_health: 115,
    });
  });
});
