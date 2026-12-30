import { toKey } from "./computeStreak";
import { gainEnergeia } from "./leveling";

/**
 * What pressing + or - on a habit does to the player's numbers.
 *
 * Pure, so the rules can be tested without a database. scoreHabit.ts reads the
 * rows, calls these, and writes the result.
 */

export type Direction = "up" | "down";

// ── Streaks ───────────────────────────────────────────────────────────────────

/** First day of the current period, `YYYY-MM-DD`. Weeks start on Monday. */
export function periodStart(resetFrequency: string, now: Date): string {
  const [year, month, day] = [now.getFullYear(), now.getMonth(), now.getDate()];
  if (resetFrequency === "Weekly") {
    const daysSinceMonday = (now.getDay() + 6) % 7;
    return toKey(new Date(year, month, day - daysSinceMonday));
  }
  if (resetFrequency === "Monthly") return toKey(new Date(year, month, 1));
  return toKey(now);
}

/**
 * The streak after a press.
 *
 * A positive press counts once per period, so pressing twice in a day does not
 * add two. A negative one costs a step, and stops at -1, the broken state.
 */
export function streakAfter(
  direction: Direction,
  streak: number,
  alreadyCountedThisPeriod: boolean,
): number {
  if (direction === "down") return Math.max(streak - 1, -1);
  return alreadyCountedThisPeriod ? streak : streak + 1;
}

/**
 * How the streak shifts rewards and penalties, best tier first.
 *
 * Blue (7+):   +2 energeia, 50% lighter penalty
 * Green (1-6): +1 energeia, 25% lighter penalty
 * Yellow (0):  no bonus,    full penalty
 * Red (<0):    no bonus,    25% heavier penalty
 */
const STREAK_TIERS = [
  { from: 7, bonus: 2, penalty: 0.5 },
  { from: 1, bonus: 1, penalty: 0.75 },
  { from: 0, bonus: 0, penalty: 1 },
];
const BROKEN_STREAK = { bonus: 0, penalty: 1.25 };

const tierFor = (streak: number) =>
  STREAK_TIERS.find((tier) => streak >= tier.from) ?? BROKEN_STREAK;

// ── Health and energeia ───────────────────────────────────────────────────────

const REWARD_BY_DIFFICULTY: Record<number, number> = { 1: 1, 5: 3, 10: 5 };
const MAX_PENALTY = 5;
const HEALTH_DAMAGE = 1.5;

export interface StatChange {
  health: number;
  energeia: number;
}

export function statChange(difficulty: number, direction: Direction, streak: number): StatChange {
  const level = Math.min(Math.max(difficulty, 1), 10);
  const tier = tierFor(streak);

  if (direction === "up") {
    return { health: 0, energeia: (REWARD_BY_DIFFICULTY[level] ?? 1) + tier.bonus };
  }
  const penalty = Math.min(level, MAX_PENALTY) * tier.penalty;
  return { health: -Math.round(penalty * HEALTH_DAMAGE), energeia: -Math.round(penalty) };
}

export interface ScoredProfile {
  current_health: number;
  max_health: number;
  base_max_health: number | null;
  current_energeia: number;
  level: number;
  energeia_currency: number;
  player_class: string | null;
  /** When a consumable buff ends, ISO time. Null or past means no buff. */
  buff_until?: string | null;
}

/** Totals across equipped gear. */
export interface GearBonus {
  energeia: number;
  health: number;
  currency: number;
}

export const NO_GEAR: GearBonus = { energeia: 0, health: 0, currency: 0 };

/** Extra energeia and coin per positive press while a consumable buff is running. */
export const HABIT_BUFF = 1;

/** Whether a buff ending at `until` still runs at `now`. The end instant itself is over. */
export function isBuffActive(until: string | null | undefined, now: Date): boolean {
  if (!until) return false;
  return new Date(until).getTime() > now.getTime();
}

/** Adds the buff to gear while it runs. Gear bonus and buff are plain sums. */
export function withBuff(gear: GearBonus, until: string | null | undefined, now: Date): GearBonus {
  if (!isBuffActive(until, now)) return gear;
  return {
    ...gear,
    energeia: gear.energeia + HABIT_BUFF,
    currency: gear.currency + HABIT_BUFF,
  };
}

/** Ten percent on top of what was earned, before gear. Monks in XP, nobles in coin. */
function classBonus(playerClass: string | null, earned: number) {
  const bonus = Math.round(earned * 0.1);
  const cls = playerClass?.toLowerCase();
  return { energeia: cls === "monk" ? bonus : 0, currency: cls === "noble" ? bonus : 0 };
}

export type ProfileUpdate = Pick<
  ScoredProfile,
  "current_health" | "current_energeia" | "level" | "energeia_currency"
> & { base_max_health?: number; max_health?: number };

function applyPenalty(profile: ScoredProfile, change: StatChange): ProfileUpdate {
  return {
    current_health: Math.max(
      Math.min(profile.current_health + change.health, profile.max_health),
      0,
    ),
    // Floors at 0, so a penalty never takes a level away.
    current_energeia: Math.max(profile.current_energeia + change.energeia, 0),
    level: profile.level,
    energeia_currency: profile.energeia_currency,
  };
}

/**
 * Max health after levelling.
 *
 * Each level adds 5 plus the equipped health bonus. The growth is banked in the
 * base so it survives unequipping the gear, while the gear's own bonus stays
 * derived and disappears with it.
 */
function grownHealth(profile: ScoredProfile, levels: number, gearHealth: number) {
  const base = profile.base_max_health ?? profile.max_health - gearHealth;
  const grownBase = base + levels * (5 + gearHealth);
  const max = grownBase + gearHealth;
  return { base_max_health: grownBase, max_health: max, current_health: max };
}

function applyReward(profile: ScoredProfile, change: StatChange, gear: GearBonus): ProfileUpdate {
  const bonus = classBonus(profile.player_class, change.energeia);
  const { level, energeia } = gainEnergeia(
    { level: profile.level, energeia: profile.current_energeia },
    change.energeia + gear.energeia + bonus.energeia,
  );
  const levels = level - profile.level;

  return {
    current_health: Math.min(profile.current_health, profile.max_health),
    current_energeia: energeia,
    level,
    energeia_currency: profile.energeia_currency + change.energeia + gear.currency + bonus.currency,
    ...(levels > 0 ? grownHealth(profile, levels, gear.health) : {}),
  };
}

/** The profile columns to write after a press. */
export function applyStatChange(
  profile: ScoredProfile,
  change: StatChange,
  gear: GearBonus,
): ProfileUpdate {
  return change.energeia > 0 ? applyReward(profile, change, gear) : applyPenalty(profile, change);
}

// ── Achievements ──────────────────────────────────────────────────────────────

const STREAK_MILESTONES = [7, 30, 180, 365];
const LEVEL_MILESTONES = [10, 20, 30];
const ANNIVERSARIES = [1, 2, 3];
const MS_PER_YEAR = 1000 * 60 * 60 * 24 * 365.25;

const reached = (prefix: string, milestones: number[], value: number) =>
  milestones.filter((milestone) => value >= milestone).map((milestone) => `${prefix}_${milestone}`);

export function scoreAchievements(direction: Direction, streak: number, level: number): string[] {
  const forStreak =
    direction === "up" ? ["first_task", ...reached("streak", STREAK_MILESTONES, streak)] : [];
  return [...forStreak, ...reached("level", LEVEL_MILESTONES, level)];
}

export function anniversaryAchievements(createdAt: string, now: Date): string[] {
  const years = (now.getTime() - new Date(createdAt).getTime()) / MS_PER_YEAR;
  return reached("year", ANNIVERSARIES, years);
}
