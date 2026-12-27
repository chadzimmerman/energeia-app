import * as Application from "expo-application";
import { Platform } from "react-native";
import { isVersionAtLeast, checkMinVersion } from "../versionCheck";
import { supabase } from "../supabase";
import { installSupabaseMock, queriesTo, setTable } from "@/test/supabaseMock";

jest.mock("expo-application", () => ({ nativeApplicationVersion: "1.0.0" }));

/** Points the app_config lookup at a value, or makes it throw. */
const mockConfig = (result: { data?: { value: string } | null } | Error) => {
  (supabase.from as jest.Mock).mockReturnValue({
    select: () => ({
      eq: () => ({
        maybeSingle: () =>
          result instanceof Error ? Promise.reject(result) : Promise.resolve(result),
      }),
    }),
  });
};

const setAppVersion = (v: string | null) => {
  (Application as { nativeApplicationVersion: string | null }).nativeApplicationVersion = v;
};

beforeEach(() => {
  jest.clearAllMocks();
  setAppVersion("1.0.0");
});

describe("isVersionAtLeast", () => {
  it("accepts an exact match", () => {
    expect(isVersionAtLeast("1.2.3", "1.2.3")).toBe(true);
  });

  it("accepts a higher patch", () => {
    expect(isVersionAtLeast("1.2.4", "1.2.3")).toBe(true);
  });

  it("rejects a lower patch", () => {
    expect(isVersionAtLeast("1.2.2", "1.2.3")).toBe(false);
  });

  it("compares numerically, not as strings", () => {
    // "1.10.0" < "1.9.0" as a string compare. Getting this wrong locks out the
    // newest build and lets the oldest through.
    expect(isVersionAtLeast("1.10.0", "1.9.0")).toBe(true);
    expect(isVersionAtLeast("1.9.0", "1.10.0")).toBe(false);
  });

  it("weighs major over minor and patch", () => {
    expect(isVersionAtLeast("2.0.0", "1.99.99")).toBe(true);
    expect(isVersionAtLeast("1.99.99", "2.0.0")).toBe(false);
  });

  it("handles double digit majors", () => {
    expect(isVersionAtLeast("10.0.0", "9.0.0")).toBe(true);
    expect(isVersionAtLeast("9.0.0", "10.0.0")).toBe(false);
  });

  it("counts a missing part as zero, on either side", () => {
    expect(isVersionAtLeast("1.2.0", "1.2")).toBe(true);
    expect(isVersionAtLeast("1.2", "1.2.0")).toBe(true);
    expect(isVersionAtLeast("1.2.0", "2")).toBe(false);
    expect(isVersionAtLeast("1.2", "1.2.1")).toBe(false);
  });

  it("compares a fourth part when there is one", () => {
    expect(isVersionAtLeast("1.2.3.4", "1.2.3.5")).toBe(false);
    expect(isVersionAtLeast("1.2.3", "1.2.3.0")).toBe(true);
  });

  it("ignores space around a version", () => {
    expect(isVersionAtLeast("1.0.0", " 2.0.0\n")).toBe(false);
    expect(isVersionAtLeast("2.0.0", " 1.0.0\n")).toBe(true);
  });

  it.each(["", " ", "abc", "v9.0.0", "9.x", "9..0", "9.", ".9", "-9.0.0", "9.0.0-beta", "9,0,0"])(
    "blocks nobody when the minimum is malformed: %p",
    (minimum) => {
      expect(isVersionAtLeast("1.2.0", minimum)).toBe(true);
    },
  );

  it("blocks nobody when a part of the minimum is absurdly long", () => {
    for (const minimum of ["9".repeat(400), `1.${"9".repeat(400)}`, "10000.0.0"]) {
      expect(isVersionAtLeast("1.2.0", minimum)).toBe(true);
    }
  });

  it("still enforces a high but plausible minimum", () => {
    expect(isVersionAtLeast("1.2.0", "99.0.0")).toBe(false);
    expect(isVersionAtLeast("1.2.0", "9999.0.0")).toBe(false);
  });

  it("does not block a build whose own version is unreadable", () => {
    expect(isVersionAtLeast("dev", "1.0.0")).toBe(true);
  });
});

describe("checkMinVersion", () => {
  it("passes when the running version meets the minimum", async () => {
    setAppVersion("1.2.0");
    mockConfig({ data: { value: "1.0.0" } });
    await expect(checkMinVersion()).resolves.toBe(true);
  });

  it("blocks when the running version is below the minimum", async () => {
    setAppVersion("1.0.0");
    mockConfig({ data: { value: "2.0.0" } });
    await expect(checkMinVersion()).resolves.toBe(false);
  });

  // The next three are the whole reason this function is worth testing. A gate
  // that fails closed turns any backend hiccup into a total outage: every
  // install shows a blocking update modal for a release that does not exist.

  it("fails open when the config row is missing", async () => {
    mockConfig({ data: null });
    await expect(checkMinVersion()).resolves.toBe(true);
  });

  it("fails open when the query throws", async () => {
    mockConfig(new Error("network unreachable"));
    await expect(checkMinVersion()).resolves.toBe(true);
  });

  it("fails open when the app reports no version at all", async () => {
    // nativeApplicationVersion is null on some simulator builds. Defaulting to
    // "0.0.0" would block every one of them, so the error path has to win.
    setAppVersion(null);
    mockConfig(new Error("no version"));
    await expect(checkMinVersion()).resolves.toBe(true);
  });

  it.each([null, 9, {}])("fails open when the stored value is not text: %p", async (value) => {
    mockConfig({ data: { value: value as unknown as string } });
    await expect(checkMinVersion()).resolves.toBe(true);
  });

  it("does not apply the iOS minimum on another platform", async () => {
    // Android and iOS are released separately, and the only update link is to
    // the App Store.
    const platform = jest.replaceProperty(Platform, "OS", "android");
    mockConfig({ data: { value: "2.0.0" } });
    await expect(checkMinVersion()).resolves.toBe(true);
    platform.restore();
  });

  it("never throws, whatever the backend does", async () => {
    mockConfig(new Error("boom"));
    await expect(checkMinVersion()).resolves.toBeDefined();
  });
});

describe("the minimum it reads", () => {
  beforeEach(() => installSupabaseMock());

  it("asks app_config for the minimum iOS version", async () => {
    // A wrong table or key finds no row, which fails open and disables the gate.
    setTable("app_config", [{ value: "2.0.0" }]);
    await expect(checkMinVersion()).resolves.toBe(false);
    expect(queriesTo("app_config")[0]).toContainEqual(["eq", "key", "min_ios_version"]);
  });

  it("treats an app that reports no version as older than any minimum", async () => {
    setAppVersion(null);
    setTable("app_config", [{ value: "0.0.1" }]);
    await expect(checkMinVersion()).resolves.toBe(false);
    setTable("app_config", [{ value: "0.0.0" }]);
    await expect(checkMinVersion()).resolves.toBe(true);
  });
});
