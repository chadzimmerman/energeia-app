/** What a quest card shows, worked out from the quest and the player's progress. */

export interface Quest {
  id: number;
  title: string;
  intro_text: string;
  completion_text: string;
  part_number: number;
  required_items_count: number;
  required_item_name: string;
  quest_image: string | null;
  quest_type: string | null; // "fight" | "collection" | null
  boss_difficulty: number | null;
}

export interface QuestProgress {
  id: string;
  story_id: number;
  current_count: number;
  is_completed?: boolean | null;
  is_paused?: boolean | null;
}

export type ProgressByQuest = Record<number, QuestProgress>;

export interface QuestStatus {
  isCompleted: boolean;
  /** 0 to 1 for a quest in progress. Can pass 1; the bar clamps it. */
  ratio: number;
  text: string;
  barColor: string;
}

const COMPLETED: QuestStatus = {
  isCompleted: true,
  ratio: 1,
  text: "✅ Complete!",
  barColor: "#3498DB",
};

export function indexByQuest(rows: QuestProgress[] | null | undefined): ProgressByQuest {
  return Object.fromEntries((rows ?? []).map((row) => [row.story_id, row]));
}

/** Parts open in order: each is locked until the one before it is complete. */
export function isQuestLocked(quests: Quest[], index: number, progress: ProgressByQuest): boolean {
  return index > 0 && !progress[quests[index - 1].id]?.is_completed;
}

export function describeQuest(quest: Quest, progress: QuestProgress | undefined): QuestStatus {
  if (progress?.is_completed === true) return COMPLETED;

  const count = progress?.current_count ?? 0;
  const goal = quest.required_items_count;
  const ratio = goal > 0 ? count / goal : 0;
  // Capped at the goal so it never shows 44/40.
  const tally = `${Math.min(count, goal)}/${goal}`;

  if (quest.quest_type === "fight") {
    return { isCompleted: false, ratio, text: `⚔️ ${tally} HP dealt`, barColor: "#E74C3C" };
  }
  return {
    isCompleted: false,
    ratio,
    text: `${tally} ${quest.required_item_name}`,
    barColor: "#2ECC71",
  };
}
