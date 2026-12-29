import { MAX_USERNAME_LENGTH, displayText, validateUsername } from "../username";

const HIDDEN = ["\u0007", "\u00AD", "\u200B", "\u200F", "\u202E", "\u2066", "\uFEFF"];

/** Names that draw as nothing, as another name, or over the lines around them. */
const UNSEEN = {
  "a trailing joiner": "Mary\u200D",
  "a joiner between letters": "Ma\u200Dry",
  "a non-joiner": "Mary\u200C",
  "Hangul fillers": "\u3164".repeat(3),
  "blank Braille cells": "\u2800".repeat(3),
  "tag characters": "Mary\u{E0041}\u{E007F}",
  "a grapheme joiner": "Mary\u034F",
  "a word joiner": "Mary\u2060Ann",
  "a style selector on a letter": "Mary\uFE0F",
  "a joiner with emoji on one side": "Mary👩\u200D",
  "marks with no letter": "\u0301 \u0301 \u0301",
  "stacked accents": `a${"\u0301".repeat(29)}`,
  "stacked marks of one script": `\u0E01${"\u0E47".repeat(9)}`,
};

const LEGITIMATE = [
  "Αντώνιος",
  "مُحَمَّد",
  "Мария",
  "Nguyễn Thị",
  "မြို့",
  "Ann 👩\u200D🌾",
  "Ann 👩🏽\u200D🌾",
  "Ann ❤\uFE0F",
  "Ann 🏳\uFE0F\u200D🌈",
  "Ann 1\uFE0F\u20E3",
];

describe("validateUsername", () => {
  it("trims the name and derives its handle", () => {
    expect(validateUsername("  Mary  of Egypt ")).toEqual({
      valid: true,
      username: "Mary  of Egypt",
      handle: "mary_of_egypt",
    });
  });

  it("names what is wrong with a name of the wrong length", () => {
    expect(validateUsername("   ")).toMatchObject({ valid: false, title: "Invalid Name" });
    expect(validateUsername(" Al ")).toMatchObject({ valid: false, title: "Too Short" });
    expect(validateUsername("a".repeat(MAX_USERNAME_LENGTH + 1))).toMatchObject({
      valid: false,
      title: "Too Long",
    });
  });

  it("accepts a name at either limit", () => {
    expect(validateUsername("Ann").valid).toBe(true);
    expect(validateUsername("a".repeat(MAX_USERNAME_LENGTH)).valid).toBe(true);
  });

  it("rejects characters that hide or reorder text", () => {
    for (const hidden of HIDDEN) {
      expect(validateUsername(`Mary${hidden}Ann`)).toMatchObject({
        valid: false,
        error: "Username contains characters that cannot be displayed.",
      });
    }
  });

  it.each(Object.entries(UNSEEN))("rejects %s", (_name, text) => {
    expect(validateUsername(text)).toMatchObject({ valid: false, title: "Invalid Name" });
  });

  it("accepts names in other scripts, and emoji", () => {
    for (const name of LEGITIMATE) {
      expect(validateUsername(name)).toMatchObject({ valid: true, username: name });
    }
  });

  it("stores one spelling of an accented name", () => {
    expect(validateUsername("Jose\u0301")).toEqual(validateUsername("Jos\u00E9"));
    expect(validateUsername("Jose\u0301")).toMatchObject({
      username: "Jos\u00E9",
      handle: "jos\u00E9",
    });
  });

  it("accepts two marks on a letter, not three", () => {
    expect(validateUsername("Maq\u0301\u0302").valid).toBe(true);
    expect(validateUsername("Maq\u0301\u0302\u0303").valid).toBe(false);
  });
});

describe("displayText", () => {
  it("drops every hidden character and keeps the rest", () => {
    expect(displayText(` ma${HIDDEN.join("")}ry `, "Pilgrim")).toBe("mary");
  });

  it("draws a look-alike as the name it imitates", () => {
    for (const text of ["Mary\u200D", "Mary\u3164", "Mary\u2800", "Mary\u{E0041}", "Ma\u034Fry"]) {
      expect(displayText(text, "Pilgrim")).toBe("Mary");
    }
  });

  it("keeps two marks of a stack", () => {
    expect(displayText(`q${"\u0301".repeat(29)}`, "Pilgrim")).toBe("q\u0301\u0301");
  });

  it("leaves ordinary names as they are", () => {
    for (const name of LEGITIMATE) expect(displayText(name, "Pilgrim")).toBe(name);
  });

  it("falls back when nothing visible is left", () => {
    const blank = ["\u200B\u202E", "\u3164\u3164", "\u2800", "\u0301"];
    for (const text of [null, undefined, "", "  ", ...blank]) {
      expect(displayText(text, "Pilgrim")).toBe("Pilgrim");
    }
  });
});
