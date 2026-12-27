/**
 * Rules for a player's name. Other group members see it, so what is accepted
 * here and what is drawn from someone else's row are both kept to visible text.
 */

export const MIN_USERNAME_LENGTH = 3;
export const MAX_USERNAME_LENGTH = 30;

// Control characters, zero-width characters, and the marks that change reading
// direction. The zero-width joiners (200C, 200D) are left out: emoji and several
// scripts need them.
const HIDDEN_CHARACTERS =
  /[\u0000-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B\u200E\u200F\u2028-\u202E\u2060-\u206F\uFEFF]/g;

export type UsernameValidation =
  | { valid: true; username: string; handle: string }
  | { valid: false; title: string; error: string };

/** Validates a typed name, and derives the handle stored beside it. */
export function validateUsername(input: string): UsernameValidation {
  const username = input.trim();

  if (!username) {
    return { valid: false, title: "Invalid Name", error: "Username cannot be empty." };
  }
  if (username.length < MIN_USERNAME_LENGTH) {
    return {
      valid: false,
      title: "Too Short",
      error: `Username must be at least ${MIN_USERNAME_LENGTH} characters.`,
    };
  }
  if (username.length > MAX_USERNAME_LENGTH) {
    return {
      valid: false,
      title: "Too Long",
      error: `Username can be at most ${MAX_USERNAME_LENGTH} characters.`,
    };
  }
  if (username.replace(HIDDEN_CHARACTERS, "") !== username) {
    return {
      valid: false,
      title: "Invalid Name",
      error: "Username contains characters that cannot be displayed.",
    };
  }
  return { valid: true, username, handle: username.toLowerCase().replace(/\s+/g, "_") };
}

/** Text written by another player, made safe to draw, or the fallback if none is left. */
export function displayText(text: string | null | undefined, fallback: string): string {
  return text?.replace(HIDDEN_CHARACTERS, "").trim() || fallback;
}
