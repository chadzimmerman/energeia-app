/** Damage both ways in a fight quest. */

export interface Attacker {
  playerClass: string | null | undefined;
  level: number;
  energeia: number;
  /** Total defense across equipped gear. Only fighters strike with it. */
  defense: number;
}

/**
 * How hard the class hits.
 *
 * A monk's energeia fuels the strike and a fighter's gear does. A noble gets
 * nothing here: their bonuses are coins and XP.
 */
function classMultiplier({ playerClass, energeia, defense }: Attacker): number {
  const cls = playerClass?.toLowerCase();
  if (cls === "monk") return 1 + energeia / 100;
  if (cls === "fighter") return 1 + defense / 5;
  return 1;
}

/** Damage one positive habit press deals to the boss. */
export function damageToBoss(habitDifficulty: number, attacker: Attacker): number {
  const levelMultiplier = 1 + attacker.level / 100;
  return Math.ceil(habitDifficulty * levelMultiplier * classMultiplier(attacker));
}

const DAMAGE_PER_RED = 0.05;
const MAX_RED_DAMAGE = 0.5;

/**
 * Damage the boss deals once a day.
 *
 * 2% of max health per point of boss difficulty (1 to 3), raised 5% for each red
 * log yesterday and capped at half again.
 */
export function damageFromBoss(
  maxHealth: number,
  bossDifficulty: number,
  redsYesterday: number,
): number {
  const base = Math.ceil(maxHealth * bossDifficulty * 0.02);
  return Math.ceil(base * (1 + Math.min(redsYesterday * DAMAGE_PER_RED, MAX_RED_DAMAGE)));
}
