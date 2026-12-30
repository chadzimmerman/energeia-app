import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { deviceStorageFor, secureStorage } from "../secureStorage";

const mockVault = new Map<string, string>();
jest.mock("expo-secure-store", () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
  getItemAsync: jest.fn(async (key: string) => mockVault.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => void mockVault.set(key, value)),
  deleteItemAsync: jest.fn(async (key: string) => void mockVault.delete(key)),
}));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const KEY = "sb-project-auth-token";
const session = (token: string, padding = 0) =>
  JSON.stringify({ refresh_token: token, name: "Zoë 🧙", padding: "x".repeat(padding) });
const onDisk = async () => JSON.stringify(await AsyncStorage.multiGet([KEY]));
const vaultText = () => [...mockVault.values()].join("");

beforeEach(async () => {
  mockVault.clear();
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

describe("storing a session", () => {
  it("gives back what was stored, and leaves none of it in AsyncStorage", async () => {
    await secureStorage.setItem(KEY, session("first"));
    await expect(secureStorage.getItem(KEY)).resolves.toBe(session("first"));
    expect(await onDisk()).not.toContain("first");
    expect(vaultText()).toContain("first");
  });

  it("splits a value that is too long for one entry", async () => {
    const long = session("long", 5000);
    await secureStorage.setItem(KEY, long);
    expect(mockVault.size).toBe(3);
    for (const chunk of mockVault.values()) expect(chunk.length).toBeLessThanOrEqual(2000);
    await expect(secureStorage.getItem(KEY)).resolves.toBe(long);
  });

  it("stores multi-byte text as ASCII chunks and gives back the exact original", async () => {
    const text = JSON.stringify({ name: "Zoë Müller 🧙‍♀️ café ".repeat(400) });
    await secureStorage.setItem(KEY, text);
    expect(mockVault.size).toBeGreaterThan(1);
    for (const chunk of mockVault.values()) {
      expect(chunk).toMatch(/^[\x00-\x7F]*$/);
      expect(chunk.length).toBeLessThanOrEqual(2000);
    }
    await expect(secureStorage.getItem(KEY)).resolves.toBe(text);
  });

  it("removes leftover chunks of an earlier failed write", async () => {
    const store = async (key: string, value: string) => void mockVault.set(key, value);
    jest
      .mocked(SecureStore.setItemAsync)
      .mockImplementationOnce(store)
      .mockImplementationOnce(store)
      .mockImplementationOnce(async () => {
        throw new Error("interrupted");
      });
    await expect(secureStorage.setItem(KEY, session("first", 5000))).rejects.toThrow("interrupted");
    expect(mockVault.size).toBe(2);

    await secureStorage.setItem(KEY, session("second"));
    expect([...mockVault.keys()]).toEqual([`${KEY}.a.0`]);
    await expect(secureStorage.getItem(KEY)).resolves.toBe(session("second"));
  });

  it("keeps an empty value apart from no value", async () => {
    await secureStorage.setItem(KEY, "");
    await expect(secureStorage.getItem(KEY)).resolves.toBe("");
    await expect(secureStorage.getItem("other")).resolves.toBeNull();
  });

  it("keeps entries on this device, readable once it has been unlocked", async () => {
    await secureStorage.setItem(KEY, session("first"));
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(expect.any(String), expect.any(String), {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
  });

  it("leaves nothing of the old value behind when replacing it", async () => {
    await secureStorage.setItem(KEY, session("first", 5000));
    await secureStorage.setItem(KEY, session("second"));
    expect(mockVault.size).toBe(1);
    await secureStorage.setItem(KEY, session("third"));
    expect(mockVault.size).toBe(1);
    await expect(secureStorage.getItem(KEY)).resolves.toBe(session("third"));
  });

  it("keeps the old value when writing the new one is cut short", async () => {
    await secureStorage.setItem(KEY, session("first", 5000));
    jest.mocked(SecureStore.setItemAsync).mockImplementationOnce(async (key, value) => {
      mockVault.set(key, value);
      throw new Error("interrupted");
    });
    await expect(secureStorage.setItem(KEY, session("second", 5000))).rejects.toThrow(
      "interrupted",
    );
    await expect(secureStorage.getItem(KEY)).resolves.toBe(session("first", 5000));

    await secureStorage.setItem(KEY, session("third"));
    await expect(secureStorage.getItem(KEY)).resolves.toBe(session("third"));
    expect(mockVault.size).toBe(1);
  });

  it("does not let a read overlap a write", async () => {
    await secureStorage.setItem(KEY, session("first"));
    const write = secureStorage.setItem(KEY, session("second"));
    await expect(secureStorage.getItem(KEY)).resolves.toBe(session("second"));
    await write;
  });
});

describe("removing a session", () => {
  it("clears both stores", async () => {
    await secureStorage.setItem(KEY, session("first", 5000));
    await secureStorage.removeItem(KEY);
    expect(mockVault.size).toBe(0);
    await expect(AsyncStorage.getAllKeys()).resolves.toEqual([]);
  });

  it("still signs out when the secure store cannot be cleared", async () => {
    await secureStorage.setItem(KEY, session("first"));
    jest.mocked(SecureStore.deleteItemAsync).mockRejectedValueOnce(new Error("keychain"));
    await secureStorage.removeItem(KEY);
    await expect(secureStorage.getItem(KEY)).resolves.toBeNull();
    // Reading "nothing stored" finishes the cleanup.
    expect(mockVault.size).toBe(0);
  });
});

describe("a session from before the secure store", () => {
  it("is moved over, and the plaintext copy is gone", async () => {
    await AsyncStorage.setItem(KEY, session("old", 5000));
    await expect(secureStorage.getItem(KEY)).resolves.toBe(session("old", 5000));
    expect(await onDisk()).not.toContain("old");
    await expect(secureStorage.getItem(KEY)).resolves.toBe(session("old", 5000));
  });

  it("stays usable when it cannot be moved yet, and is moved next time", async () => {
    await AsyncStorage.setItem(KEY, session("old"));
    jest.mocked(SecureStore.setItemAsync).mockRejectedValueOnce(new Error("keychain"));
    await expect(secureStorage.getItem(KEY)).resolves.toBe(session("old"));
    expect(await onDisk()).toContain("old");

    await expect(secureStorage.getItem(KEY)).resolves.toBe(session("old"));
    expect(await onDisk()).not.toContain("old");
  });
});

describe("when the two stores disagree", () => {
  // Values alternate between two slots, so cover a stale one in each.
  it.each([1, 2])("ignores and clears entries that outlived an uninstall (%i)", async (writes) => {
    for (let i = 0; i < writes; i++) await secureStorage.setItem(KEY, session("previous", 5000));
    await AsyncStorage.clear();
    await expect(secureStorage.getItem(KEY)).resolves.toBeNull();
    expect(mockVault.size).toBe(0);
  });

  it("reads as signed out when part of the value is missing", async () => {
    await secureStorage.setItem(KEY, session("first", 5000));
    mockVault.delete([...mockVault.keys()][1]);
    await expect(secureStorage.getItem(KEY)).resolves.toBeNull();
  });

  it("reads as signed out for now when the secure store cannot be read", async () => {
    await secureStorage.setItem(KEY, session("first"));
    jest.mocked(SecureStore.getItemAsync).mockRejectedValueOnce(new Error("locked"));
    await expect(secureStorage.getItem(KEY)).resolves.toBeNull();
    await expect(secureStorage.getItem(KEY)).resolves.toBe(session("first"));
  });
});

describe("deviceStorageFor", () => {
  it("uses the secure store on phones, and AsyncStorage on the web, which has none", () => {
    expect(deviceStorageFor("ios")).toBe(secureStorage);
    expect(deviceStorageFor("android")).toBe(secureStorage);
    expect(deviceStorageFor("web")).toBe(AsyncStorage);
  });
});

describe("the Supabase client", () => {
  it("does not leave its tokens in AsyncStorage after signing in", async () => {
    process.env.EXPO_PUBLIC_SUPABASE_URL = "https://project.supabase.co";
    process.env.EXPO_PUBLIC_SUPABASE_KEY = "key";
    const body = {
      access_token: "test-access",
      refresh_token: "test-refresh",
      expires_in: 3600,
      token_type: "bearer",
      user: { id: "user-1" },
    };
    const fetchSpy = jest
      .spyOn(global, "fetch")
      .mockImplementation(async () => new Response(JSON.stringify(body), { status: 200 }));
    const { supabase } = jest.requireActual("../supabase");

    const { error } = await supabase.auth.signInWithPassword({ email: "a@b.co", password: "pw" });
    await supabase.auth.stopAutoRefresh();
    fetchSpy.mockRestore();

    expect(error).toBeNull();
    const { data } = await supabase.auth.getSession();
    expect(data.session.refresh_token).toBe("test-refresh");
    expect(await onDisk()).not.toMatch(/test-(access|refresh)/);
    expect(vaultText()).toContain("test-refresh");
  });
});
