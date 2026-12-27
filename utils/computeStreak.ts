/**
 * The streak walk, with no database and no clock of its own.
 *
 * Split out of `recomputeStreak` so it can be tested. The I/O wrapper is three
 * lines; this is where every edge case lives, and it was previously reachable
 * only through a live Supabase query on whatever today happened to be.
 *
 * `today` is a parameter rather than `new Date()` for the same reason: a test
 * that reads the system clock passes on Tuesday and fails on Sunday, because
 * the weekly branch rewinds to Monday.
 */

export type LogStatus = "green" | "orange" | "red" | "grey";
export type ResetFrequency = "Daily" | "Weekly" | "Monthly" | (string & {});

/** Log lookup keyed by `YYYY-MM-DD`, matching `habit_logs.log_date`. */
export type LogMap = Map<string, string>;

const pad = (n: number) => String(n).padStart(2, "0");

export const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

type Outcome = "green" | "red" | "blank";

/** The furthest back each walk looks, in its own unit. */
const MAX_DAYS = 400;
const MAX_WEEKS = 52;
const MAX_MONTHS = 24;

/** A red that ends the walk before any green is a broken streak, not a zero. */
const endedByRed = (streak: number) => (streak === 0 ? -1 : streak);

/** One green anywhere in a week or month keeps it, whatever else was logged. */
function periodOutcome(statuses: (string | undefined)[]): Outcome {
  if (statuses.includes("green")) return "green";
  if (statuses.includes("red")) return "red";
  return "blank";
}

/** Walks whole periods backwards from the current one, which is period 0. */
function countPeriods(outcomeOf: (periodsAgo: number) => Outcome, maxPeriods: number): number {
  let streak = 0;
  for (let ago = 0; ago < maxPeriods; ago++) {
    const outcome = outcomeOf(ago);
    if (outcome === "red") return endedByRed(streak);
    if (outcome === "green") streak++;
    // An orange-only or empty period. The current, still-incomplete one is
    // allowed to be blank; any earlier blank ends the streak.
    else if (ago > 0) return streak;
  }
  return streak;
}

function weeklyStreak(logMap: LogMap, today: Date): number {
  // getDay() is Sunday-first; the week here starts Monday.
  const daysSinceMonday = (today.getDay() + 6) % 7;
  const monday = today.getDate() - daysSinceMonday;

  return countPeriods((weeksAgo) => {
    const statuses = Array.from({ length: 7 }, (_, day) =>
      logMap.get(
        toKey(new Date(today.getFullYear(), today.getMonth(), monday - weeksAgo * 7 + day)),
      ),
    );
    return periodOutcome(statuses);
  }, MAX_WEEKS);
}

function monthlyStreak(logMap: LogMap, today: Date): number {
  return countPeriods((monthsAgo) => {
    // Day 0 of the next month is the last day of this one, which handles
    // February and leap years without a table. A negative month rolls the year.
    const lastDay = new Date(today.getFullYear(), today.getMonth() - monthsAgo + 1, 0);
    const statuses = Array.from({ length: lastDay.getDate() }, (_, i) =>
      logMap.get(toKey(new Date(lastDay.getFullYear(), lastDay.getMonth(), i + 1))),
    );
    return periodOutcome(statuses);
  }, MAX_MONTHS);
}

const isGap = (status: string | undefined) => !status || status === "grey" || status === "orange";

function dailyStreak(logMap: LogMap, today: Date): number {
  let streak = 0;
  for (let ago = 0; ago < MAX_DAYS; ago++) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ago);
    const status = logMap.get(toKey(day));

    // A gap does not end the streak. Today is allowed to be unlogged, and an
    // orange day in the past is skipped rather than counted, so the walk
    // continues to look for greens beyond it.
    if (isGap(status)) continue;
    if (status !== "green") return endedByRed(streak);
    streak++;
  }
  return streak;
}

/**
 * Derives a streak level from habit log history.
 *
 * green  → counts toward the streak (increment)
 * orange → tempted but held on; neutral, does not increment OR break the streak
 * red    → failure; breaks the streak
 * grey / no row → gap; today is allowed to be unlogged without breaking anything
 *
 * A red found before any green yields -1, which the habits page renders as a
 * broken streak rather than a neutral zero. The result is never below -1.
 */
export function computeStreak(
  logMap: LogMap,
  resetFrequency: ResetFrequency,
  today: Date = new Date(),
): number {
  if (resetFrequency === "Weekly") return weeklyStreak(logMap, today);
  if (resetFrequency === "Monthly") return monthlyStreak(logMap, today);
  return dailyStreak(logMap, today);
}
