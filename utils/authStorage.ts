import AsyncStorage from "@react-native-async-storage/async-storage";
import { deviceStorage } from "./secureStorage";

/**
 * Storage for the auth client that can keep the session in memory only.
 *
 * During a password reset the session must not outlive the app: if it is closed
 * before a new password is saved, the next launch should start signed out.
 */
const memory = new Map<string, string>();
let holding = false;

// Device storage keeps a pointer in AsyncStorage under the same key as the value.
const sessionKeys = async () =>
  (await AsyncStorage.getAllKeys()).filter((key) => /^sb-.+-auth-token$/.test(key));

export const authStorage = {
  getItem: async (key: string) => memory.get(key) ?? deviceStorage.getItem(key),
  setItem: async (key: string, value: string) => {
    if (holding) {
      memory.set(key, value);
      return;
    }
    memory.delete(key);
    await deviceStorage.setItem(key, value);
  },
  removeItem: async (key: string) => {
    memory.delete(key);
    await deviceStorage.removeItem(key);
  },
};

/** Moves the session off disk and keeps it in memory until released. */
export async function holdSession() {
  holding = true;
  for (const key of await sessionKeys()) {
    const value = await deviceStorage.getItem(key);
    // Anything written since the hold began is newer than what is on disk.
    if (value !== null && !memory.has(key)) memory.set(key, value);
    await deviceStorage.removeItem(key);
  }
}

/** Goes back to storing on disk, taking along whatever was held. */
export async function releaseSession() {
  holding = false;
  for (const [key, value] of [...memory]) {
    await deviceStorage.setItem(key, value);
    memory.delete(key);
  }
}

/** Forgets the session on this device without contacting the server. */
export async function dropSession() {
  memory.clear();
  for (const key of await sessionKeys()) await deviceStorage.removeItem(key);
}
