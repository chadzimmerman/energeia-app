import { LINK_FAILURE, authRedirect, isRecoveryExchange, parseAuthCallback } from "../authLinks";

// Linking.parse reads the dev-server host; a release build has none.
jest.mock("expo-constants", () => ({
  __esModule: true,
  ...jest.requireActual("expo-constants"),
  default: { expoConfig: { scheme: "energeiaapp" }, linkingUri: "" },
}));

const CODE = "3f2b8c1e-5d4a-4e6f-9a7b-0c1d2e3f4a5b";
const CALLBACK = "energeiaapp://auth/callback";

describe("parseAuthCallback", () => {
  it("reads a PKCE code", () => {
    expect(parseAuthCallback(`${CALLBACK}?code=${CODE}`)).toEqual({ code: CODE });
  });

  it.each([
    `energeiaapp://settings?code=${CODE}`,
    `energeiaapp://auth/other?code=${CODE}`,
    `energeiaapp://other/callback?code=${CODE}`,
    `energeiaapp://auth/callback/extra?code=${CODE}`,
    `https://auth/callback?code=${CODE}`,
  ])("ignores %s, which is not the auth callback", (url) => {
    expect(parseAuthCallback(url)).toBeNull();
  });

  it("still checks the code when a link repeats it", () => {
    expect(parseAuthCallback(`${CALLBACK}?code=${CODE}&code=x`)).toEqual({ code: null });
  });

  it("uses only the code when a link carries more", () => {
    expect(parseAuthCallback(`${CALLBACK}?code=${CODE}&token_hash=h&type=signup`)).toEqual({
      code: CODE,
    });
  });

  it.each(["signup", "invite", "magiclink", "recovery", "email_change", "email", "sms", ""])(
    "finds nothing usable in a token hash of type '%s'",
    (type) => {
      expect(parseAuthCallback(`${CALLBACK}?token_hash=h&type=${type}`)).toEqual({ code: null });
    },
  );

  it.each([
    "?access_token=a&refresh_token=r",
    "?access_token=a&refresh_token=r&type=recovery",
    "#access_token=a&refresh_token=r",
  ])("never accepts session tokens from the link: %s", (rest) => {
    expect(parseAuthCallback(`${CALLBACK}${rest}`)).toEqual({ code: null });
  });

  it.each(["", "?code=", "?code=abc", `?code=${CODE}0`, `?code=0${CODE}`])(
    "finds nothing usable in empty or malformed parameters: '%s'",
    (query) => {
      expect(parseAuthCallback(`${CALLBACK}${query}`)).toEqual({ code: null });
    },
  );
});

describe("isRecoveryExchange", () => {
  it("is true only when the client says a password reset was completed", () => {
    expect(isRecoveryExchange({ redirectType: "PASSWORD_RECOVERY" })).toBe(true);
    expect(isRecoveryExchange({ redirectType: null })).toBe(false);
    expect(isRecoveryExchange({})).toBe(false);
  });
});

describe("LINK_FAILURE", () => {
  it("tells the player to ask for another link, and why this one failed", () => {
    expect(LINK_FAILURE).toMatch(/different device.*request a new one/i);
    expect(LINK_FAILURE).toMatch(/already been used.*request a new one/i);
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

  it("takes a player off the reset screen when nothing is being recovered", () => {
    expect(authRedirect(true, false, "reset-password")).toBe("/(tabs)");
  });
});
