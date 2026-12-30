import { installSupabaseMock, setTable, writesTo } from "@/test/supabaseMock";
import { progressWithFirstQuestStarted } from "../questStart";
import type { Quest, QuestProgress } from "../questProgress";

const quests = [{ id: 11 }, { id: 12 }] as Quest[];
const started = { id: "new", story_id: 11, current_count: 0 } as QuestProgress;

beforeEach(() => {
  installSupabaseMock();
  setTable("user_story_progress", [{ ...started }]);
});

describe("progressWithFirstQuestStarted", () => {
  it("starts part 1 for a player with no progress", async () => {
    const progress = await progressWithFirstQuestStarted("user-1", quests, []);

    expect(writesTo("user_story_progress")).toEqual([
      { op: "insert", payload: [{ user_id: "user-1", story_id: 11, current_count: 0 }] },
    ]);
    expect(progress).toEqual({ 11: started });
  });

  it("leaves existing progress alone, so part 1 never gets a second row", async () => {
    const row = { id: "p", story_id: 12, current_count: 3 } as QuestProgress;
    const progress = await progressWithFirstQuestStarted("user-1", quests, [row]);

    expect(writesTo("user_story_progress")).toEqual([]);
    expect(progress).toEqual({ 12: row });
  });

  it.each([[[]], [null]])("starts nothing when there are no quests (%p)", async (none) => {
    expect(await progressWithFirstQuestStarted("user-1", none, null)).toEqual({});
    expect(writesTo("user_story_progress")).toEqual([]);
  });

  it("shows the quest as unstarted when the insert fails", async () => {
    setTable("user_story_progress", []);
    expect(await progressWithFirstQuestStarted("user-1", quests, null)).toEqual({});
  });
});
