import { spendItem } from "@/utils/spendItem";
import { installSupabaseMock, queriesTo, setWriteError, writesTo } from "@/test/supabaseMock";

beforeEach(installSupabaseMock);

const spend = () => spendItem("user-1", "item-1", { energeia_currency: 40 });

it("writes the profile, then removes the item", async () => {
  await spend();
  expect(queriesTo("profiles")).toEqual([
    [
      ["update", { energeia_currency: 40 }],
      ["eq", "id", "user-1"],
    ],
  ]);
  expect(queriesTo("user_inventory")).toEqual([[["delete"], ["eq", "id", "item-1"]]]);
});

it("keeps the item when the profile is refused", async () => {
  setWriteError("profiles", new Error("out of range"));
  await expect(spend()).rejects.toThrow("out of range");
  expect(writesTo("user_inventory")).toEqual([]);
});

it("reports an item that could not be removed", async () => {
  setWriteError("user_inventory", new Error("offline"));
  await expect(spend()).rejects.toThrow("offline");
});
