import { supabase } from "./supabase";
import {
  indexByQuest,
  type ProgressByQuest,
  type Quest,
  type QuestProgress,
} from "./questProgress";

/**
 * The player's progress by quest, starting part 1 for them if they have none.
 *
 * Any existing row counts as progress, so a player who already began a line is
 * never given a second row for its first part.
 */
export async function progressWithFirstQuestStarted(
  userId: string,
  quests: Quest[] | null,
  rows: QuestProgress[] | null,
): Promise<ProgressByQuest> {
  const progress = indexByQuest(rows);
  if (!quests?.length || rows?.length) return progress;

  const firstId = quests[0].id;
  const { data: started } = await supabase
    .from("user_story_progress")
    .insert([{ user_id: userId, story_id: firstId, current_count: 0 }])
    .select()
    .single();

  if (started) progress[firstId] = started;
  return progress;
}
