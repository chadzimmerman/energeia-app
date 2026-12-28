import {
  installSupabaseMock,
  queriesTo,
  setTable,
  setWriteError,
  writesTo,
} from "@/test/supabaseMock";
import { resetCharacter } from "../classReset";

beforeEach(() => {
  installSupabaseMock();
  setTable("profiles", [{ id: "user-1" }]);
});

describe("resetCharacter", () => {
  it("returns the player to level 1 with no class, base health included", async () => {
    await resetCharacter("user-1", "scroll");

    expect(writesTo("profiles")).toEqual([
      {
        op: "update",
        payload: {
          level: 1,
          energeia_currency: 0,
          current_energeia: 0,
          base_max_health: 100,
          max_health: 100,
          current_health: 100,
          player_class: null,
          character_image_path: null,
        },
      },
    ]);
    expect(queriesTo("profiles")[0]).toContainEqual(["eq", "id", "user-1"]);
  });

  it("takes off class gear and leaves everything else worn", async () => {
    setTable("user_inventory", [
      { id: "robe", item: { required_class: "monk" } },
      { id: "icon", item: { required_class: null } },
      { id: "gone", item: null },
    ]);
    await resetCharacter("user-1", "scroll");

    const [read, unequip] = queriesTo("user_inventory");
    expect(read).toContainEqual(["eq", "user_id", "user-1"]);
    expect(read).toContainEqual(["eq", "is_equipped", true]);
    expect(unequip).toEqual([
      ["update", { is_equipped: false }],
      ["in", "id", ["robe"]],
    ]);
  });

  it("uses up the scroll and nothing else", async () => {
    await resetCharacter("user-1", "scroll");
    expect(writesTo("user_inventory")).toEqual([{ op: "delete" }]);
    expect(queriesTo("user_inventory").at(-1)).toEqual([["delete"], ["eq", "id", "scroll"]]);
  });

  it("keeps the scroll when the profile is refused", async () => {
    setWriteError("profiles", new Error("denied"));
    await expect(resetCharacter("user-1", "scroll")).rejects.toThrow("denied");
    expect(writesTo("user_inventory")).toEqual([]);
  });
});
