import { supabase } from "./supabase";
import { toKey } from "./computeStreak";
import { grantAchievement } from "./grantAchievement";
import { advanceQuest, rollForScroll } from "./questEvents";
import {
  NO_GEAR,
  applyStatChange,
  periodStart,
  scoreAchievements,
  statChange,
  streakAfter,
  withBuff,
  type Direction,
  type GearBonus,
  type ScoredProfile,
} from "./scoring";
import { sumEquippedBuff, type EquippedBuffRow } from "./statBonuses";

interface ScoredHabit {
  is_positive: boolean;
  is_negative: boolean;
  streak_level: number;
  difficulty: number;
  reset_frequency: string;
}

/** One press, by one user, on one day. */
interface Press {
  userId: string;
  habitId: string;
  direction: Direction;
  now: Date;
}

export type ScoreResult = { died: false } | { died: true; lostItemName: string | null };

async function readHabit({ userId, habitId, direction }: Press): Promise<ScoredHabit> {
  const { data: habit, error } = await supabase
    .from("user_habits")
    .select("is_positive, is_negative, streak_level, difficulty, reset_frequency")
    .eq("id", habitId)
    .eq("user_id", userId)
    .single();
  if (error || !habit) throw error || new Error("Habit not found.");

  // A habit only supports the directions it was created with, and scoring it
  // the other way still moves health and energeia. The UI hides the unusable
  // arrow, but a list rendered before an edit landed can still be holding the
  // old buttons, so validate against the row we just read rather than trusting
  // what was on screen.
  //
  // This is a client-side check. It keeps the app honest about its own state,
  // but it is not enforcement: anyone holding the anon key can write to the
  // table directly, so the authoritative guard belongs in an RLS policy or a
  // scoring RPC.
  const isAllowed = direction === "up" ? habit.is_positive : habit.is_negative;
  if (!isAllowed) throw new Error(`Habit ${habitId} cannot be scored ${direction}.`);
  return habit;
}

/** Whether a green log already counted this period, so a second press adds nothing. */
async function countedThisPeriod(
  { userId, habitId, now }: Press,
  resetFrequency: string,
): Promise<boolean> {
  const { data } = await supabase
    .from("habit_logs")
    .select("id")
    .eq("habit_id", habitId)
    .eq("user_id", userId)
    .eq("status", "green")
    .gte("log_date", periodStart(resetFrequency, now))
    .lte("log_date", toKey(now))
    .maybeSingle();
  return !!data;
}

async function readProfile(userId: string): Promise<ScoredProfile> {
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "current_health, max_health, base_max_health, current_energeia, level, energeia_currency, player_class, buff_until",
    )
    .eq("id", userId)
    .single();
  if (error || !data) throw error || new Error("Profile not found.");
  return data;
}

async function readGearBonus(userId: string): Promise<GearBonus> {
  const { data } = await supabase
    .from("user_inventory")
    .select("item:item_master_id(hidden_stat_type, hidden_buff_value)")
    .eq("user_id", userId)
    .eq("is_equipped", true);
  const rows = data as EquippedBuffRow[] | null;
  return {
    energeia: sumEquippedBuff(rows, "energeia"),
    health: sumEquippedBuff(rows, "health"),
    currency: sumEquippedBuff(rows, "currency"),
  };
}

const logPress = ({ userId, habitId, direction, now }: Press, notes: string) =>
  supabase.from("habit_logs").upsert(
    {
      habit_id: habitId,
      user_id: userId,
      log_date: toKey(now),
      status: direction === "up" ? "green" : "red",
      notes,
    },
    { onConflict: "habit_id, log_date" },
  );

/** The calendar log is a record of the press, so failing to write it does not undo one. */
async function logPressOrWarn(press: Press, streak: number): Promise<void> {
  const { error } = await logPress(press, `Auto-logged via button press. Streak: ${streak}`);
  if (error) console.error("Calendar Log Error:", error.message);
}

/** Takes one random item from the player, and returns its name. */
async function loseRandomItem(userId: string): Promise<string | null> {
  const { data: inventory } = await supabase
    .from("user_inventory")
    .select("id, item_master_id")
    .eq("user_id", userId);
  if (!inventory?.length) return null;

  const victim = inventory[Math.floor(Math.random() * inventory.length)];
  const { data: item } = await supabase
    .from("items_master")
    .select("name")
    .eq("id", victim.item_master_id)
    .single();
  await supabase.from("user_inventory").delete().eq("id", victim.id);
  return item?.name ?? null;
}

/** Death: lose an item, the level and all energeia, and wake at full health. */
async function die(press: Press, maxHealth: number, streak: number): Promise<ScoreResult> {
  const { error } = await supabase
    .from("profiles")
    .update({ level: 1, current_energeia: 0, energeia_currency: 0, current_health: maxHealth })
    .eq("id", press.userId);
  if (error) throw error;

  const lostItemName = await loseRandomItem(press.userId);
  await logPress(press, `Fallen. Streak: ${streak}`);
  return { died: true, lostItemName };
}

/**
 * Scores one press of a habit: streak, stats, achievements, calendar, quests.
 *
 * Throws if the habit or profile cannot be read, or if either cannot be written.
 */
export async function scoreHabit(
  userId: string,
  habitId: string,
  direction: Direction,
): Promise<ScoreResult> {
  const press: Press = { userId, habitId, direction, now: new Date() };
  const habit = await readHabit(press);

  const counted = direction === "up" && (await countedThisPeriod(press, habit.reset_frequency));
  const streak = streakAfter(direction, habit.streak_level, counted);

  const profile = await readProfile(userId);
  const gear =
    direction === "up"
      ? withBuff(await readGearBonus(userId), profile.buff_until, press.now)
      : NO_GEAR;
  const change = statChange(habit.difficulty, direction, habit.streak_level);
  const update = applyStatChange(profile, change, gear);

  const { error: streakError } = await supabase
    .from("user_habits")
    .update({ streak_level: streak })
    .eq("id", habitId);
  if (streakError) throw streakError;

  if (update.current_health <= 0) return die(press, profile.max_health, streak);

  const { error: profileError } = await supabase.from("profiles").update(update).eq("id", userId);
  if (profileError) throw profileError;

  if (update.level > profile.level) {
    alert(
      `You have reached Level ${update.level}!\nMax health increased to ${update.max_health} and fully restored.`,
    );
  }
  for (const achievement of scoreAchievements(direction, streak, update.level)) {
    grantAchievement(userId, achievement);
  }

  await logPressOrWarn(press, streak);

  if (direction === "up") {
    await advanceQuest(userId, {
      difficulty: habit.difficulty,
      playerClass: profile.player_class ?? "",
      level: profile.level,
      energeia: profile.current_energeia,
    });
    await rollForScroll(userId);
  }
  return { died: false };
}
