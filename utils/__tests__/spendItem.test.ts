import { spendItem } from "@/utils/spendItem";
import {
  installSupabaseMock,
  queriesTo,
  setTable,
  setWriteError,
  writesTo,
} from "@/test/supabaseMock";

beforeEach(() => {
  installSupabaseMock();
  setTable("profiles", [{ id: "user-1" }]);
  jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

const spend = () => spendItem("user-1", "item-1", { energeia_currency: 40 });

it("writes the profile, then removes the item", async () => {
  await expect(spend()).resolves.toBe(true);
  expect(queriesTo("profiles")).toEqual([
    [["update", { energeia_currency: 40 }], ["eq", "id", "user-1"], ["select", "id"], ["single"]],
  ]);
  expect(queriesTo("user_inventory")).toEqual([[["delete"], ["eq", "id", "item-1"]]]);
});

it("keeps the item when the profile is refused", async () => {
  setWriteError("profiles", new Error("out of range"));
  await expect(spend()).rejects.toThrow("out of range");
  expect(writesTo("user_inventory")).toEqual([]);
});

it("keeps the item when no profile was changed", async () => {
  setTable("profiles", []);
  await expect(spend()).rejects.toThrow("Profile not found.");
  expect(writesTo("user_inventory")).toEqual([]);
});

it("tells the caller when only the item is left over", async () => {
  setWriteError("user_inventory", new Error("offline"));
  await expect(spend()).resolves.toBe(false);
});
