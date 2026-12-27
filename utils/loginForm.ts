import { supabase } from "./supabase";
import { checkNewPassword } from "./passwordPolicy";

export type AuthMode = "login" | "signup" | "forgot";

// Must be the app's deep-link scheme, not the Supabase host. Pointing at the
// project URL drops the user on a Supabase page instead of returning them to the
// app, so _layout's auth/callback handler never runs and the link cannot
// complete.
const CALLBACK_URL = "energeiaapp://auth/callback";

/** What is wrong with the form, or null if it can be submitted. */
export function loginFormError(mode: AuthMode, email: string, password: string): string | null {
  if (mode === "forgot") return email ? null : "Please enter your email address.";
  if (!email || !password) return "Please enter your email and password.";

  // Signup only. Signing in must not apply the current floor to a password
  // chosen under an older one, or an existing user is locked out of their own
  // account by a rule that did not exist when they made it.
  if (mode === "login") return null;
  const check = checkNewPassword(password);
  return check.valid ? null : check.error;
}

const REQUESTS: Record<
  AuthMode,
  (email: string, password: string) => Promise<{ error: Error | null }>
> = {
  login: (email, password) => supabase.auth.signInWithPassword({ email, password }),
  signup: (email, password) =>
    supabase.auth.signUp({ email, password, options: { emailRedirectTo: CALLBACK_URL } }),
  forgot: (email) => supabase.auth.resetPasswordForEmail(email, { redirectTo: CALLBACK_URL }),
};

/** Sends the form to Supabase. Throws whatever error it answers with. */
export async function submitLoginForm(
  mode: AuthMode,
  email: string,
  password: string,
): Promise<void> {
  const { error } = await REQUESTS[mode](email, password);
  if (error) throw error;
}
