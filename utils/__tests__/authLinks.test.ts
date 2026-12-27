import { LINK_FAILURE, authRedirect, isAuthCallback, parseAuthLink } from "../authLinks";

describe("isAuthCallback", () => {
  it("accepts only the auth callback path", () => {
    expect(isAuthCallback("energeiaapp://auth/callback?code=abc")).toBe(true);
    expect(isAuthCallback("energeiaapp://settings?code=abc")).toBe(false);
  });
});

describe("parseAuthLink", () => {
  it("reads a PKCE code", () => {
    expect(parseAuthLink({ code: "abc" })).toEqual({
      kind: "code",
      code: "abc",
      isRecovery: false,
    });
  });

  it("marks a recovery link, so the reset screen follows", () => {
    expect(parseAuthLink({ code: "abc", type: "recovery" })?.isRecovery).toBe(true);
    expect(parseAuthLink({ token_hash: "h", type: "recovery" })?.isRecovery).toBe(true);
  });

  it.each(["signup", "invite", "magiclink", "recovery", "email_change", "email"])(
    "accepts an emailed token of type %s",
    (type) => {
      expect(parseAuthLink({ token_hash: "h", type })).toEqual({
        kind: "otp",
        tokenHash: "h",
        type,
        isRecovery: type === "recovery",
      });
    },
  );

  it("prefers the code when a link carries both", () => {
    expect(parseAuthLink({ code: "abc", token_hash: "h", type: "signup" })?.kind).toBe("code");
  });

  it("ignores a token type Supabase does not send", () => {
    expect(parseAuthLink({ token_hash: "h", type: "sms" })).toBeNull();
    expect(parseAuthLink({ token_hash: "h", type: "" })).toBeNull();
    expect(parseAuthLink({ token_hash: "h" })).toBeNull();
  });

  // The attack this guards against: a page opens the app with tokens of its own,
  // and the player is signed in to an account somebody else controls.
  it("never accepts session tokens from the link", () => {
    expect(parseAuthLink({ access_token: "a", refresh_token: "r" })).toBeNull();
    expect(parseAuthLink({ access_token: "a", refresh_token: "r", type: "recovery" })).toBeNull();
  });

  it("ignores empty, repeated and missing parameters", () => {
    expect(parseAuthLink({ code: "" })).toBeNull();
    expect(parseAuthLink({ code: ["a", "b"] })).toBeNull();
    expect(parseAuthLink({ token_hash: "", type: "signup" })).toBeNull();
    expect(parseAuthLink({ token_hash: ["a", "b"], type: "signup" })).toBeNull();
    expect(parseAuthLink({ token_hash: "h", type: ["signup", "email"] })).toBeNull();
    expect(parseAuthLink({})).toBeNull();
    expect(parseAuthLink(null)).toBeNull();
  });
});

describe("LINK_FAILURE", () => {
  it("tells the player to ask for another link, and why this one failed", () => {
    expect(LINK_FAILURE.code).toMatch(/different device.*request a new one/i);
    expect(LINK_FAILURE.otp).toMatch(/already been used.*request a new one/i);
  });
});

describe("authRedirect", () => {
  it("sends a signed-out player to login, once", () => {
    expect(authRedirect(false, false, "(tabs)")).toBe("/login");
    expect(authRedirect(false, true, "reset-password")).toBe("/login");
    expect(authRedirect(false, false, undefined)).toBe("/login");
    expect(authRedirect(false, false, "login")).toBeNull();
  });

  it("holds a recovering player on the reset screen", () => {
    expect(authRedirect(true, true, "(tabs)")).toBe("/reset-password");
    expect(authRedirect(true, true, "login")).toBe("/reset-password");
    expect(authRedirect(true, true, "reset-password")).toBeNull();
  });

  it("takes a signed-in player off login, and otherwise leaves them be", () => {
    expect(authRedirect(true, false, "login")).toBe("/(tabs)");
    expect(authRedirect(true, false, "(tabs)")).toBeNull();
  });
});
