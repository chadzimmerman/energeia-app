import { expo } from "../../app.json";

describe("app.json", () => {
  it("keeps app data out of Android backups", () => {
    expect(expo.android).toHaveProperty("allowBackup", false);
  });

  it("sets up the secure store, without a Face ID prompt the app never shows", () => {
    expect(expo.plugins).toContainEqual(["expo-secure-store", { faceIDPermission: false }]);
  });
});
