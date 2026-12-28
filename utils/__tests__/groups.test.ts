import {
  abandonGroupQuest,
  createGroup,
  joinGroup,
  leaveGroup,
  startGroupQuest,
} from "@/utils/groups";
import { installSupabaseMock, queriesTo, rpcCalls, setRpc, setRpcError } from "@/test/supabaseMock";

beforeEach(() => {
  installSupabaseMock();
  jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

describe("joining a group", () => {
  it("sends the code as the other player's app shows it", async () => {
    setRpc("join_group_result", "joined");
    expect(await joinGroup(" ab12cd ")).toBe("joined");
    expect(rpcCalls()).toEqual([["join_group", { code: "AB12CD" }], ["join_group_result"]]);
  });

  it.each(["not_found", "full", "already_in_group", "rate_limited"])(
    "passes on %s",
    async (result) => {
      setRpc("join_group_result", result);
      expect(await joinGroup("AB12CD")).toBe(result);
    },
  );

  it("is failed when the call fails", async () => {
    // An earlier join's result is still there, and must not be taken for this one's.
    setRpc("join_group_result", "joined");
    setRpcError("join_group", new Error("offline"));
    expect(await joinGroup("AB12CD")).toBe("failed");
  });

  describe.each([
    ["could not be read", () => setRpcError("join_group_result", new Error("offline"))],
    ["is one this version does not know", () => setRpc("join_group_result", "banned")],
  ])("when the result %s", (_name, arrange) => {
    beforeEach(arrange);

    it("goes by whether the player is in a group now", async () => {
      setRpc("get_my_group_id", "group-1");
      expect(await joinGroup("AB12CD")).toBe("joined");
    });

    it("is failed when they are not", async () => {
      setRpc("get_my_group_id", null);
      expect(await joinGroup("AB12CD")).toBe("failed");
    });

    it("is unknown when that cannot be read either", async () => {
      setRpcError("get_my_group_id", new Error("offline"));
      expect(await joinGroup("AB12CD")).toBe("unknown");
    });
  });
});

describe.each([
  ["create_group", { group_name: "Fathers" }, () => createGroup("Fathers")],
  ["leave_group", undefined, () => leaveGroup()],
  ["start_group_quest", { quest: 7 }, () => startGroupQuest(7)],
  ["abandon_group_quest", { quest: 7 }, () => abandonGroupQuest(7)],
])("%s", (name, args, call) => {
  it("is one call, with no write to a table", async () => {
    expect(await call()).toBe(true);
    expect(rpcCalls()).toEqual([args ? [name, args] : [name]]);
    for (const table of ["profiles", "groups", "group_story_progress", "user_inventory"]) {
      expect(queriesTo(table)).toEqual([]);
    }
  });

  it("reports a failure", async () => {
    setRpcError(name, new Error("denied"));
    expect(await call()).toBe(false);
  });
});
