import { MAX_USERNAME_LENGTH, displayText, validateUsername } from "../username";

const HIDDEN = ["\u0007", "\u00AD", "\u200B", "\u200F", "\u202E", "\u2066", "\uFEFF"];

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

  it("accepts names in other scripts, and joined emoji", () => {
    for (const name of ["Αντώνιος", "مريم", "Мария", "Ann 👩\u200D🌾"]) {
      expect(validateUsername(name).valid).toBe(true);
    }
  });
});

describe("displayText", () => {
  it("drops every hidden character and keeps the rest", () => {
    expect(displayText(` ma${HIDDEN.join("")}ry `, "Pilgrim")).toBe("mary");
  });

  it("falls back when nothing visible is left", () => {
    for (const text of [null, undefined, "", "  ", "\u200B\u202E"]) {
      expect(displayText(text, "Pilgrim")).toBe("Pilgrim");
    }
  });
});
