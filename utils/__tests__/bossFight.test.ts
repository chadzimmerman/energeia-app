import { damageFromBoss, damageToBoss } from "../bossFight";

describe("damageToBoss", () => {
  const attacker = { playerClass: "Noble", level: 0, energeia: 100, defense: 10 };

  it("is the habit's difficulty for a class with no bonus", () => {
    expect(damageToBoss(5, attacker)).toBe(5);
    expect(damageToBoss(5, { ...attacker, playerClass: null })).toBe(5);
  });

  it("adds a percent per level, rounded up", () => {
    expect(damageToBoss(10, { ...attacker, level: 50 })).toBe(15);
    expect(damageToBoss(10, { ...attacker, level: 1 })).toBe(11);
  });

  it("strikes with a monk's energeia and not their gear", () => {
    expect(damageToBoss(5, { ...attacker, playerClass: "Monk" })).toBe(10);
  });

  it("strikes with a fighter's gear and not their energeia", () => {
    expect(damageToBoss(5, { ...attacker, playerClass: "Fighter" })).toBe(15);
  });
});

describe("damageFromBoss", () => {
  it("is 2% of max health per point of difficulty, rounded up", () => {
    expect(damageFromBoss(100, 1, 0)).toBe(2);
    expect(damageFromBoss(100, 3, 0)).toBe(6);
    expect(damageFromBoss(110, 1, 0)).toBe(3);
  });

  it("hits harder for each red log yesterday, capped at half again", () => {
    expect(damageFromBoss(1000, 1, 2)).toBe(22);
    expect(damageFromBoss(1000, 1, 10)).toBe(30);
    expect(damageFromBoss(1000, 1, 50)).toBe(30);
  });
});
