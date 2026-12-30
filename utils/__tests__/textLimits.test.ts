import { editableMaxLength } from "../textLimits";

describe("editableMaxLength", () => {
  it("is the cap for text at or under it", () => {
    expect(editableMaxLength(10, "")).toBe(10);
    expect(editableMaxLength(10, "a".repeat(10))).toBe(10);
  });

  it("leaves room for stored text that is already longer, so it can be cut down", () => {
    expect(editableMaxLength(10, "a".repeat(15))).toBe(15);
  });
});
