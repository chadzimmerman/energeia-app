/**
 * Where the session lives during a password reset, using the real auth client
 * and in-memory device storage. "On disk" is what a restarted app would find.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { authStorage, dropSession, holdSession, releaseSession } from "@/utils/authStorage";
import { deviceStorage } from "@/utils/secureStorage";

const mockVault = new Map<string, string>();
jest.mock("expo-secure-store", () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
  getItemAsync: async (key: string) => mockVault.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void mockVault.set(key, value),
  deleteItemAsync: async (key: string) => void mockVault.delete(key),
}));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const user = { id: "user-1", email: "a@example.com" };
const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

let offline: boolean;
const makeClient = () =>
  createClient("http://localhost:1", "key", {
    global: {
      fetch: (async (input: RequestInfo | URL) => {
        if (offline) throw new TypeError("Network request failed");
        return String(input).includes("/token")
          ? json({
              access_token: "a.b.c",
              refresh_token: "r",
              token_type: "bearer",
              expires_in: 3600,
              user,
            })
          : json(String(input).includes("/user") ? user : {});
      }) as typeof fetch,
    },
    auth: {
      flowType: "pkce",
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: authStorage,
    },
  });

const sessionOf = async ({ auth }: ReturnType<typeof makeClient>) =>
  (await auth.getSession()).data.session;
const afterRestart = async () => {
  const disk = await deviceStorage.getItem("sb-localhost-auth-token");
  return disk ? JSON.parse(disk) : null;
};

const signIn = async () => {
  const client = makeClient();
  await client.auth.signInWithPassword({ email: user.email, password: "correct horse" });
  return client;
};

beforeEach(async () => {
  offline = false;
  await dropSession();
  await releaseSession();
  await AsyncStorage.clear();
  mockVault.clear();
});

it("keeps an ordinary session across a restart", async () => {
  await signIn();
  expect(await afterRestart()).not.toBeNull();
});

it("leaves no session behind if the app is killed while held", async () => {
  const client = await signIn();
  await holdSession();
  expect(await afterRestart()).toBeNull();
  expect(await sessionOf(client)).not.toBeNull();
});

it("saves a new password while held, then keeps the session once released", async () => {
  const client = await signIn();
  await holdSession();
  const { error } = await client.auth.updateUser({ password: "battery staple" });
  expect(error).toBeNull();
  expect(await afterRestart()).toBeNull();

  await releaseSession();
  expect(await afterRestart()).not.toBeNull();
  expect(await sessionOf(client)).not.toBeNull();
});

it("leaves nothing to release after signing out", async () => {
  const client = await signIn();
  await holdSession();
  await client.auth.signOut({ scope: "local" });
  await releaseSession();
  expect(await sessionOf(client)).toBeNull();
  expect(await afterRestart()).toBeNull();
});

it("can sign out offline once the session is dropped", async () => {
  const client = await signIn();
  await holdSession();
  offline = true;
  // The client keeps the session when it cannot reach the server.
  expect((await client.auth.signOut({ scope: "local" })).error).not.toBeNull();
  expect(await sessionOf(client)).not.toBeNull();

  const events: string[] = [];
  client.auth.onAuthStateChange((event) => void events.push(event));
  await dropSession();
  expect((await client.auth.signOut({ scope: "local" })).error).toBeNull();
  expect(events).toContain("SIGNED_OUT");
  expect(await sessionOf(client)).toBeNull();
});

describe("holding", () => {
  const KEY = "sb-localhost-auth-token";

  it("moves only the session off disk", async () => {
    const others = [`${KEY}-code-verifier`, `old-${KEY}`, "theme"];
    for (const key of [...others, KEY]) await AsyncStorage.setItem(key, "value");
    await holdSession();
    expect([...(await AsyncStorage.getAllKeys())].sort()).toEqual([...others].sort());
  });

  it("reads back what was written while held, and stores it on release", async () => {
    await holdSession();
    await authStorage.setItem(KEY, "refreshed");
    expect(await authStorage.getItem(KEY)).toBe("refreshed");
    expect(await AsyncStorage.getItem(KEY)).toBeNull();

    await releaseSession();
    expect(await AsyncStorage.getItem(KEY)).toBe("refreshed");
  });

  it("keeps a session written as the hold begins over the one on disk", async () => {
    await AsyncStorage.setItem(KEY, "older");
    const held = holdSession();
    await authStorage.setItem(KEY, "newer");
    await held;
    expect(await authStorage.getItem(KEY)).toBe("newer");
  });

  it("reads from disk again after release", async () => {
    await AsyncStorage.setItem(KEY, "held");
    await holdSession();
    await releaseSession();
    await AsyncStorage.setItem(KEY, "changed");
    expect(await authStorage.getItem(KEY)).toBe("changed");
  });
});
