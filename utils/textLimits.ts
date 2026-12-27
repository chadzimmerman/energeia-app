/** Longest text each free-text input accepts, in characters. */
export const MAX_HABIT_TITLE_LENGTH = 100;
export const MAX_NOTES_LENGTH = 2000;
export const MAX_FEEDBACK_LENGTH = 4000;

/**
 * The maxLength for an input that may open on stored text longer than its cap.
 * iOS refuses every edit that leaves the text over maxLength, so such text could
 * not even be shortened a letter at a time.
 */
export const editableMaxLength = (cap: number, text: string): number => Math.max(cap, text.length);
