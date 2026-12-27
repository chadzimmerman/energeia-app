import {
  installSupabaseMock,
  queriesTo,
  setTable,
  setTableError,
  setWriteError,
  writesTo,
} from "@/test/supabaseMock";
import { renamePet } from "../renamePet";

beforeEach(() => {
  installSupabaseMock();
  setTable("user_inventory", [{ pet_rename_count: 0 }]);
});

describe("renamePet", () => {
  it("spends the free rename, on that animal only", async () => {
    await expect(renamePet("inv-1", "Rex", false)).resolves.toEqual({
      renamed: true,
      renameCount: 1,
    });
    expect(writesTo("user_inventory")).toEqual([
      { op: "update", payload: { pet_name: "Rex", pet_rename_count: 1 } },
    ]);
    for (const query of queriesTo("user_inventory")) {
      expect(query).toContainEqual(["eq", "id", "inv-1"]);
    }
  });

  // The screen can be stale: another device may have spent the rename already.
  it("refuses when the database says the free one is gone", async () => {
    setTable("user_inventory", [{ pet_rename_count: 1 }]);
    await expect(renamePet("inv-1", "Rex", false)).resolves.toEqual({
      renamed: false,
      renameCount: 1,
    });
    expect(writesTo("user_inventory")).toEqual([]);
  });

  it("lets a subscriber rename without spending anything", async () => {
    setTable("user_inventory", [{ pet_rename_count: 4 }]);
    await expect(renamePet("inv-1", "Rex", true)).resolves.toEqual({
      renamed: true,
      renameCount: 4,
    });
  });

  it("counts a row that predates the column as never renamed", async () => {
    setTable("user_inventory", [{}]);
    expect((await renamePet("inv-1", "Rex", false)).renameCount).toBe(1);
    setTable("user_inventory", []);
    expect((await renamePet("inv-1", "Rex", false)).renameCount).toBe(1);
  });

  it("writes nothing when the count cannot be read", async () => {
    setTableError("user_inventory", new Error("offline"));
    await expect(renamePet("inv-1", "Rex", false)).rejects.toThrow("offline");
    expect(writesTo("user_inventory")).toEqual([]);
  });

  it("reports a write that was refused", async () => {
    setWriteError("user_inventory", new Error("denied"));
    await expect(renamePet("inv-1", "Rex", false)).rejects.toThrow("denied");
  });
});
