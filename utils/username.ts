/**
 * Rules for a player's name. Other group members see it, so what is accepted
 * here and what is drawn from someone else's row are both kept to visible text.
 */

export const MIN_USERNAME_LENGTH = 3;
export const MAX_USERNAME_LENGTH = 30;

// The joiners and style selectors that build one emoji out of several characters.
// Anywhere else they draw nothing, so two different names could look the same.
const PART_OF_EMOJI = [
  String.raw`(?<=\p{Extended_Pictographic}\uFE0F?|\p{Emoji_Modifier})\u200D(?=\p{Extended_Pictographic})`,
  String.raw`(?<=\p{Extended_Pictographic})[\uFE0E\uFE0F]`,
  String.raw`(?<=[0-9#*])\uFE0F(?=\u20E3)`,
].join("|");

// Characters that draw nothing or change reading direction: Unicode's own list of
// invisible characters, control characters, and the blank Braille cell.
const HIDDEN_CHARACTERS = new RegExp(
  String.raw`(?!${PART_OF_EMOJI})[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cs}\u2028\u2029\u2800\uFFF9-\uFFFB]`,
  "gu",
);

// Marks stacked high enough to draw over the lines around them. Accents shared
// between scripts stop at two; some scripts put up to four of their own marks on
// one letter.
const EXCESS_MARKS =
  /(?<=(?:(?=\p{M})\p{Script=Inherited}){2})(?=\p{M})\p{Script=Inherited}|(?<=\p{M}{4})\p{M}/gu;

const VISIBLE_CHARACTER = /[^\s\p{M}]/u;

/** The part of a text that can be seen, with each accented letter spelled one way. */
const visibleText = (text: string): string => {
  const shown = text
    .replace(HIDDEN_CHARACTERS, "")
    .normalize("NFC")
    .replace(EXCESS_MARKS, "")
    .trim();
  return VISIBLE_CHARACTER.test(shown) ? shown : "";
};

export type UsernameValidation =
  | { valid: true; username: string; handle: string }
  | { valid: false; title: string; error: string };

/** Validates a typed name, and derives the handle stored beside it. */
export function validateUsername(input: string): UsernameValidation {
  const username = input.normalize("NFC").trim();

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
  if (visibleText(username) !== username) {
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
  return visibleText(text ?? "") || fallback;
}
