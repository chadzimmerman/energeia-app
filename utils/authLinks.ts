import type { EmailOtpType } from "@supabase/supabase-js";

/**
 * Decides what an incoming auth link is allowed to do.
 *
 * Any page or app can open an energeiaapp:// link, so every value here is
 * written by whoever made the link and is treated that way.
 */

// Types Supabase can send on an email link. Anything else is ignored.
const OTP_TYPES: readonly string[] = [
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
] satisfies EmailOtpType[];

const isOtpType = (type: unknown): type is EmailOtpType =>
  typeof type === "string" && OTP_TYPES.includes(type);

export type AuthLink =
  | { kind: "code"; code: string; isRecovery: boolean }
  | { kind: "otp"; tokenHash: string; type: EmailOtpType; isRecovery: boolean };

type LinkParams = Record<string, string | string[] | undefined>;

export const isAuthCallback = (url: string) => url.includes("auth/callback");

/**
 * Reads an auth link's parameters, or returns null for one to ignore.
 *
 * Deliberately no implicit-flow branch. Reading access_token and refresh_token
 * out of the URL fragment and calling setSession() would accept tokens from
 * whoever wrote the link: any page can open
 * energeiaapp://auth/callback#access_token=... and silently sign the user into
 * an account the attacker controls, after which everything they log is written
 * into that account. The client pins flowType: 'pkce', so real links arrive as
 * ?code=.
 */
export function parseAuthLink(params: LinkParams | null | undefined): AuthLink | null {
  const { code, token_hash: tokenHash, type } = params ?? {};
  const isRecovery = type === "recovery";

  if (typeof code === "string" && code) return { kind: "code", code, isRecovery };

  // The type is checked against the known set rather than cast, so a crafted
  // link cannot push an arbitrary string into verifyOtp.
  if (typeof tokenHash === "string" && tokenHash && isOtpType(type)) {
    return { kind: "otp", tokenHash, type, isRecovery };
  }
  return null;
}

/** Why a link did not work, in words the player can act on. */
export const LINK_FAILURE: Record<AuthLink["kind"], string> = {
  code:
    "This link could not be opened. It may have expired, or it may have been " +
    "requested on a different device. Please request a new one.",
  otp:
    "This link could not be opened. It may have expired or already been used. " +
    "Please request a new one.",
};

/**
 * Where the player has to be sent, or null if they are already in the right place.
 *
 * Someone recovering is held on the reset screen until the password is actually
 * changed, otherwise the reset silently turns into a plain sign-in and nothing
 * gets fixed.
 */
export function authRedirect(
  hasSession: boolean,
  isRecovering: boolean,
  route: string | undefined,
): "/login" | "/reset-password" | "/(tabs)" | null {
  if (!hasSession) return route === "login" ? null : "/login";
  if (isRecovering) return route === "reset-password" ? null : "/reset-password";
  return route === "login" ? "/(tabs)" : null;
}
