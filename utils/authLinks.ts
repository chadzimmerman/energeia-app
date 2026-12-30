import * as Linking from "expo-linking";

// Supabase issues authorization codes as UUIDs.
const AUTH_CODE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Reads an email link that returns to energeiaapp://auth/callback.
 *
 * Returns null when the URL is not an auth callback at all, and a null code
 * when it is one but carries nothing usable. The authorization code is the only
 * credential accepted from a link, because it can only be redeemed together
 * with the verifier this device stored when it made the request.
 */
export function parseAuthCallback(url: string): { code: string | null } | null {
  const { scheme, hostname, path, queryParams } = Linking.parse(url);
  if (scheme !== "energeiaapp" || hostname !== "auth" || path !== "callback") return null;

  const code = queryParams?.code;
  return { code: typeof code === "string" && AUTH_CODE.test(code) ? code : null };
}

/**
 * Whether a code exchange completed a password reset.
 *
 * The client stores this next to the verifier when the reset is requested and
 * returns it from the exchange, but leaves it out of its public types.
 */
export function isRecoveryExchange(data: object): boolean {
  return (data as { redirectType?: string | null }).redirectType === "PASSWORD_RECOVERY";
}

/** Why a link did not work, in words the player can act on. */
export const LINK_FAILURE =
  "This link could not be opened. It may have expired or already been used, or it may " +
  "have been requested on a different device. Please request a new one.";

/**
 * Where the player has to be sent, or null if they are already in the right place.
 *
 * Someone recovering is held on the reset screen until the password is actually
 * changed, otherwise the reset silently turns into a plain sign-in and nothing
 * gets fixed. That screen is only for a recovery in progress, so finishing one
 * leaves through here too.
 */
export function authRedirect(
  hasSession: boolean,
  isRecovering: boolean,
  route: string | undefined,
): "/login" | "/reset-password" | "/(tabs)" | null {
  if (!hasSession) return route === "login" ? null : "/login";
  if (isRecovering) return route === "reset-password" ? null : "/reset-password";
  return route === "login" || route === "reset-password" ? "/(tabs)" : null;
}
