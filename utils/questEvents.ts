import { Alert } from "react-native";
import { supabase } from "./supabase";
import { damageFromBoss, damageToBoss } from "./bossFight";
import { toKey } from "./computeStreak";
import { energeiaReward } from "./leveling";
import { sumEquippedBuff, type EquippedBuffRow } from "./statBonuses";

/** What a habit press or a new day does to the player's active quest. */

const DROP_CHANCE = 0.167; // ~1 in 6 habit completions (collection quests only)
const SCROLL_CHANCE = 1 / 50; // ~1 drop per 10 days with 5 daily habits

export interface Scorer {
  difficulty: number;
  playerClass: string;
  level: number;
  energeia: number;
}

async function equippedDefense(userId: string): Promise<number> {
  const { data: equipped } = await supabase
    .from("user_inventory")
    .select("item:item_master_id(hidden_stat_type, hidden_buff_value)")
    .eq("user_id", userId)
    .eq("is_equipped", true);
  return sumEquippedBuff(equipped as EquippedBuffRow[] | null, "defense");
}

/**
 * How far one press moves the quest.
 *
 * Every press damages a boss. A collection quest rolls for a drop, and gets 0 on
 * a miss.
 */
async function questIncrement(userId: string, isFight: boolean, scorer: Scorer): Promise<number> {
  if (!isFight) return Math.random() < DROP_CHANCE ? 1 : 0;

  const isFighter = scorer.playerClass.toLowerCase() === "fighter";
  const defense = isFighter ? await equippedDefense(userId) : 0;
  return damageToBoss(scorer.difficulty, { ...scorer, defense });
}

async function payReward(userId: string, reward: number): Promise<void> {
  const { data: profile } = await supabase
    .from("profiles")
    .select("current_energeia, level, energeia_currency, max_health")
    .eq("id", userId)
    .single();
  if (!profile) return;
  await supabase.from("profiles").update(energeiaReward(profile, reward)).eq("id", userId);
}

/** Starts the next part of the story. Returns false if that was the last one. */
async function startNextPart(
  userId: string,
  story: { season: string; part_number: number },
): Promise<boolean> {
  const { data: next } = await supabase
    .from("seasonal_stories")
    .select("id")
    .eq("season", story.season)
    .eq("part_number", story.part_number + 1)
    .single();
  if (!next) return false;

  await supabase
    .from("user_story_progress")
    .insert([{ user_id: userId, story_id: next.id, current_count: 0 }]);
  return true;
}

/** Grants the season's equipment for the player's class, and returns its name. */
async function grantClassReward(userId: string, season: string): Promise<string | null> {
  const { data: profile } = await supabase
    .from("profiles")
    .select("player_class")
    .eq("id", userId)
    .single();
  if (!profile?.player_class) return null;

  const { data: item } = await supabase
    .from("items_master")
    .select("id, name")
    .eq("required_class", profile.player_class)
    .eq("is_quest_reward", true)
    .eq("season", season)
    .maybeSingle();
  if (!item) return null;

  await supabase
    .from("user_inventory")
    .upsert(
      { user_id: userId, item_master_id: item.id, quantity: 1, is_equipped: false },
      { onConflict: "user_id, item_master_id", ignoreDuplicates: true },
    );
  return item.name;
}

/** Pays out a finished part, and returns the message to show. */
async function completeQuestPart(userId: string, story: any): Promise<string> {
  await payReward(userId, story.reward_energeia || 0);

  // The equipment comes with the final part only.
  const hasNextPart = await startNextPart(userId, story);
  const itemName = hasNextPart ? null : await grantClassReward(userId, story.season);

  const itemLine = itemName ? `\n✨ You received: ${itemName}!` : "";
  return `🏆 Quest Part Complete!\nYou earned ${story.reward_energeia} Energeia.${itemLine} Check your Storyline tab!`;
}

/** Moves the active quest along after a positive press. */
export async function advanceQuest(userId: string, scorer: Scorer): Promise<void> {
  try {
    const { data: active, error: fetchError } = await supabase
      .from("user_story_progress")
      .select("*, seasonal_stories!inner(*)")
      .eq("user_id", userId)
      .eq("is_completed", false)
      .or("is_paused.eq.false,is_paused.is.null")
      .order("id", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (fetchError || !active) return;

    const story = active.seasonal_stories;
    const isFight = story.quest_type === "fight";
    const increment = await questIncrement(userId, isFight, scorer);
    if (!isFight && increment === 0) return;

    const count = active.current_count + increment;
    const goal = story.required_items_count;
    const isFinished = count >= goal;

    const { error: updateError } = await supabase
      .from("user_story_progress")
      .update({
        current_count: count,
        is_completed: isFinished,
        completed_at: isFinished ? new Date().toISOString() : null,
      })
      .eq("id", active.id);
    if (updateError) return;

    if (isFinished) alert(await completeQuestPart(userId, story));
    else if (isFight) alert(`⚔️ You dealt ${increment} damage! (${count}/${goal} HP dealt)`);
    else alert(`✨ You found a ${story.required_item_name}! (${count}/${goal})`);
  } catch (e) {
    console.error("Story drop error:", e);
  }
}

// ── Boss daily attack ─────────────────────────────────────────────────────────

async function countRedLogs(userId: string, dateKey: string): Promise<number> {
  const { data } = await supabase
    .from("habit_logs")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "red")
    .eq("log_date", dateKey);
  return data?.length ?? 0;
}

/** The fight the boss still owes a hit in today, or null. */
async function pendingFight(userId: string, todayKey: string) {
  const { data: active } = await supabase
    .from("user_story_progress")
    .select("*, seasonal_stories!inner(*)")
    .eq("user_id", userId)
    .eq("is_completed", false)
    .eq("is_paused", false)
    .order("id", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (active?.seasonal_stories.quest_type !== "fight") return null;
  return active.last_boss_attack_date === todayKey ? null : active;
}

const redNote = (reds: number) =>
  reds > 0 ? `\n(${reds} bad habit${reds > 1 ? "s" : ""} yesterday made it hit harder!)` : "";

/**
 * The boss strikes once a day, harder for yesterday's red logs.
 *
 * Called on focus, so the date it last struck is what stops a second hit.
 */
export async function takeBossAttack(userId: string): Promise<void> {
  try {
    const today = new Date();
    const todayKey = toKey(today);
    const fight = await pendingFight(userId, todayKey);
    if (!fight) return;

    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    const reds = await countRedLogs(userId, toKey(yesterday));

    const { data: profile } = await supabase
      .from("profiles")
      .select("current_health, max_health")
      .eq("id", userId)
      .single();
    if (!profile) return;

    const { boss_difficulty: difficulty, title } = fight.seasonal_stories;
    const damage = damageFromBoss(profile.max_health, difficulty ?? 1, reds);

    await supabase
      .from("profiles")
      .update({ current_health: Math.max(profile.current_health - damage, 0) })
      .eq("id", userId);
    await supabase
      .from("user_story_progress")
      .update({ last_boss_attack_date: todayKey })
      .eq("id", fight.id);

    alert(`⚔️ The ${title} attacks!\nYou took ${damage} damage!${redNote(reds)}`);
  } catch (e) {
    console.error("Boss attack error:", e);
  }
}

// ── Group quest notice ────────────────────────────────────────────────────────

/** Rolls for a Help Wanted notice after a positive press. */
export async function rollForScroll(userId: string): Promise<void> {
  if (Math.random() > SCROLL_CHANCE) return;

  const { data: scroll } = await supabase
    .from("items_master")
    .select("id")
    .eq("image_path", "help-wanted-scroll")
    .maybeSingle();
  if (!scroll) return;

  const { data: held } = await supabase
    .from("user_inventory")
    .select("id, quantity")
    .eq("user_id", userId)
    .eq("item_master_id", scroll.id)
    .maybeSingle();

  if (held) {
    await supabase
      .from("user_inventory")
      .update({ quantity: held.quantity + 1 })
      .eq("id", held.id);
  } else {
    await supabase
      .from("user_inventory")
      .insert({ user_id: userId, item_master_id: scroll.id, quantity: 1 });
  }

  Alert.alert(
    "📜 Help Wanted!",
    "You found a notice from the town center — someone needs help at the old healer's cottage. Check your inventory!",
  );
}
