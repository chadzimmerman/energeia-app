import * as Application from "expo-application";
import { Platform } from "react-native";
import { supabase } from "./supabase";

/**
 * The numeric parts of a dotted version, or null if the text is not one. A part
 * longer than four digits is a mistake, not a version.
 */
const parseVersion = (version: string): number[] | null => {
  const text = version.trim();
  return /^\d{1,4}(\.\d{1,4})*$/.test(text) ? text.split(".").map(Number) : null;
};

/**
 * Compares dotted versions numerically, so 1.10.0 beats 1.9.0. A string compare
 * gets that backwards, which is the classic way a version gate locks out the
 * newest build instead of the oldest.
 *
 * A missing part counts as zero. If either side is not a version there is
 * nothing to compare, and the answer is true: a typo in the config must not
 * lock every player out.
 *
 * Exported for tests only.
 */
export const isVersionAtLeast = (current: string, minimum: string): boolean => {
  const running = parseVersion(current);
  const required = parseVersion(minimum);
  if (!running || !required) return true;

  const length = Math.max(running.length, required.length);
  for (let i = 0; i < length; i++) {
    const difference = (running[i] ?? 0) - (required[i] ?? 0);
    if (difference !== 0) return difference > 0;
  }
  return true;
};

// Returns true if the running version meets the minimum, false if an update is required.
// On any error (no config row, malformed value, network failure) returns true so the gate never false-blocks.
export const checkMinVersion = async (): Promise<boolean> => {
  // The minimum is an iOS version, and the update link goes to the App Store.
  if (Platform.OS !== "ios") return true;

  try {
    const current = Application.nativeApplicationVersion ?? "0.0.0";
    const { data } = await supabase
      .from("app_config")
      .select("value")
      .eq("key", "min_ios_version")
      .maybeSingle();

    if (!data) return true;
    return isVersionAtLeast(current, data.value);
  } catch {
    return true;
  }
};
