import { supabase } from "./supabase";

/**
 * Changes the password after proving the player knows the current one.
 *
 * Supabase lets any live session set a new password, so the current one is
 * checked by signing in with it again. Returns false when it is wrong.
 */
export async function changePassword(current: string, next: string): Promise<boolean> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user?.email) throw new Error("No session found.");

  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: session.user.email,
    password: current,
  });
  if (signInError) return false;

  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) throw error;
  return true;
}
