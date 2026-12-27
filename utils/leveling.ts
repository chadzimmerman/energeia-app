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
