import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Key-value storage that keeps values in the iOS Keychain or Android Keystore.
 *
 * A secure entry should stay under 2 KB and a session can be larger, so a value
 * is split into chunks. AsyncStorage holds only a pointer to them. That makes the
 * pointer the single switch between old and new: an interrupted write leaves the
 * previous value readable. It also goes away when the app is uninstalled, which
 * Keychain entries do not.
 *
 * Before this existed the value itself was in AsyncStorage under the same key.
 * Reading one moves it over, and writing the pointer replaces the old copy.
 */
const CHUNK_LENGTH = 2000;
const POINTER = /^secure:([ab]):(\d+)$/;

type Slot = "a" | "b";
type Pointer = { slot: Slot; count: number };

// "After first unlock", because a token refresh can finish after the screen
// locks, and a refreshed session that cannot be saved signs the player out.
const OPTIONS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

const chunkKey = (key: string, slot: Slot, index: number) => `${key}.${slot}.${index}`;

function parsePointer(stored: string): Pointer | null {
  const match = POINTER.exec(stored);
  return match && { slot: match[1] as Slot, count: Number(match[2]) };
}

/** Best effort: whatever is missed here is cleared by a later write or read. */
async function clearSlot(key: string, slot: Slot) {
  try {
    let count = 0;
    while ((await SecureStore.getItemAsync(chunkKey(key, slot, count))) !== null) count++;
    // Last first, so that stopping halfway leaves no gap to hide the rest.
    while (count > 0) await SecureStore.deleteItemAsync(chunkKey(key, slot, --count));
  } catch {}
}

async function clearSlots(key: string) {
  await clearSlot(key, "a");
  await clearSlot(key, "b");
}

async function write(key: string, value: string, previous: Pointer | null) {
  const slot = previous?.slot === "a" ? "b" : "a";
  await clearSlot(key, slot);
  // Encoded, so that length is bytes and no character is split in two.
  const chunks = encodeURIComponent(value).match(new RegExp(`.{1,${CHUNK_LENGTH}}`, "g")) ?? [];
  for (const [index, chunk] of chunks.entries()) {
    await SecureStore.setItemAsync(chunkKey(key, slot, index), chunk, OPTIONS);
  }
  await AsyncStorage.setItem(key, `secure:${slot}:${chunks.length}`);
  await clearSlot(key, slot === "a" ? "b" : "a");
}

/**
 * Null if the value is incomplete or cannot be read. Throwing instead would hold
 * the app on its splash screen, and nothing is deleted, so the next read can
 * still succeed.
 */
async function readChunks(key: string, { slot, count }: Pointer) {
  try {
    const chunks: string[] = [];
    for (let index = 0; index < count; index++) {
      const chunk = await SecureStore.getItemAsync(chunkKey(key, slot, index));
      if (chunk === null) return null;
      chunks.push(chunk);
    }
    return decodeURIComponent(chunks.join(""));
  } catch {
    return null;
  }
}

async function read(key: string) {
  const stored = await AsyncStorage.getItem(key);
  if (stored === null) {
    await clearSlots(key);
    return null;
  }
  const pointer = parsePointer(stored);
  if (pointer) return readChunks(key, pointer);
  try {
    await write(key, stored, null);
  } catch {
    // Still in the old place, so still signed in. The next read tries again.
  }
  return stored;
}

async function replace(key: string, value: string) {
  await write(key, value, parsePointer((await AsyncStorage.getItem(key)) ?? ""));
}

async function remove(key: string) {
  await AsyncStorage.removeItem(key);
  await clearSlots(key);
}

// One at a time, so a read never sees chunks that a write is replacing.
let last: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const result = last.then(work);
  last = result.catch(() => {});
  return result;
}

export const secureStorage = {
  getItem: (key: string) => inTurn(() => read(key)),
  setItem: (key: string, value: string) => inTurn(() => replace(key, value)),
  removeItem: (key: string) => inTurn(() => remove(key)),
};

/** The web has no secure store, so it keeps using AsyncStorage. */
export const deviceStorageFor = (os: typeof Platform.OS) =>
  os === "web" ? AsyncStorage : secureStorage;

export const deviceStorage = deviceStorageFor(Platform.OS);
