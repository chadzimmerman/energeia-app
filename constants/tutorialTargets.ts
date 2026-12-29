/** Ids of the on-screen elements the tutorial can point at. One place, so steps and targets agree. */
export const TUTORIAL_TARGET = {
  character: "character",
  statBars: "statBars",
  habitRow: "habitRow",
  habitMinus: "habitMinus",
  habitPlus: "habitPlus",
  tabCalendar: "tabCalendar",
  tabItems: "tabItems",
  tabSettings: "tabSettings",
  userHeader: "userHeader",
} as const;

export type TutorialTargetId = (typeof TUTORIAL_TARGET)[keyof typeof TUTORIAL_TARGET];
