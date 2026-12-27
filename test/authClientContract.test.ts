/**
 * What the app relies on from the real auth client, with only the network and
 * storage faked. The recovery marker is not in the client's public types, so a
 * dependency upgrade could drop it without a type error; this would catch it.
 */
import { createClient } from "@supabase/supabase-js";
import { isRecoveryExchange } from "@/utils/authLinks";

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

const makeClient = () => {
  const store = new Map<string, string>();
  const user = { id: "user-1", email: "a@example.com" };
  const fetchStub = jest.fn(async (input: RequestInfo | URL) =>
    String(input).includes("/token")
      ? json({
          access_token: "a.b.c",
          refresh_token: "r",
          token_type: "bearer",
          expires_in: 3600,
          user,
        })
      : json(String(input).includes("/signup") ? user : {}),
  );
  return createClient("http://localhost:1", "key", {
    global: { fetch: fetchStub as unknown as typeof fetch },
    auth: {
      flowType: "pkce",
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: {
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => void store.set(k, v),
        removeItem: (k) => void store.delete(k),
      },
    },
  });
};

it("marks the exchange that follows a password reset request", async () => {
  const { auth } = makeClient();
  await auth.resetPasswordForEmail("a@example.com");
  const { data, error } = await auth.exchangeCodeForSession("code");
  expect(error).toBeNull();
  expect(isRecoveryExchange(data)).toBe(true);
});

it("does not mark the exchange that follows a signup", async () => {
  const { auth } = makeClient();
  await auth.signUp({ email: "a@example.com", password: "correct horse" });
  const { data, error } = await auth.exchangeCodeForSession("code");
  expect(error).toBeNull();
  expect(isRecoveryExchange(data)).toBe(false);
});
