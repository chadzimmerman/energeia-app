/** Energeia needed to leave a level. Level 1 needs 100, and each one after 20 more. */
export const energeiaForLevel = (level: number) => 100 + (level - 1) * 20;

export interface LevelProgress {
  level: number;
  energeia: number;
}

/** Adds energeia and carries the overflow through as many levels as it covers. */
export function gainEnergeia(current: LevelProgress, amount: number): LevelProgress {
  let { level, energeia } = current;
  energeia += amount;
  while (energeia >= energeiaForLevel(level)) {
    energeia -= energeiaForLevel(level);
    level += 1;
  }
  return { level, energeia };
}

/** The profile columns an energeia reward reads. */
export interface RewardedProfile {
  current_energeia: number;
  energeia_currency: number;
  level: number;
  max_health: number;
}

/**
 * The profile update for a flat reward: a quest finished, or a scroll read.
 *
 * It fills the bar and the wallet by the same amount. Levelling up heals to full.
 */
export function energeiaReward(profile: RewardedProfile, amount: number) {
  const gained = gainEnergeia({ level: profile.level, energeia: profile.current_energeia }, amount);
  return {
    current_energeia: gained.energeia,
    energeia_currency: profile.energeia_currency + amount,
    level: gained.level,
    ...(gained.level > profile.level ? { current_health: profile.max_health } : {}),
  };
}
