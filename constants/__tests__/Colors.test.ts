import Colors, { Palette } from "../Colors";

// WCAG relative luminance and contrast ratio for #rrggbb colours.
const channel = (hex: string, offset: number) => {
  const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) =>
  0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe("palette", () => {
  it("gives light and dark identical keys", () => {
    expect(Object.keys(Colors.dark).sort()).toEqual(Object.keys(Colors.light).sort());
  });

  it("uses only #rrggbb values", () => {
    for (const palette of [Colors.light, Colors.dark]) {
      for (const value of Object.values(palette)) {
        expect(value).toMatch(/^#[0-9A-Fa-f]{6}$|^#fff$|^#000$|^rgba\(.+\)$/);
      }
    }
  });

  it("reproduces the light values the app already paints", () => {
    expect(Colors.light.background).toBe("#fff");
    expect(Colors.light.text).toBe("#000");
    expect(Colors.light.tint).toBe("#2f95dc");
    expect(Colors.light.tabIconDefault).toBe("#CCCCCC");
  });

  it("keeps the new neutral tokens in both schemes", () => {
    expect(Colors.light.divider).toBe("#DCDCDC");
    expect(Colors.light.surfaceMuted).toBe("#F0F0F0");
    expect(Colors.light.untracked).toBe("#ECF0F1");
    expect(Colors.dark.surfaceMuted).not.toBe(Colors.light.surfaceMuted);
    expect(Colors.dark.untracked).toBe("#2B3350");
    expect(Colors.dark.scrim).toMatch(/^rgba\(0,0,0,0\.6\)$/);
  });

  it("pins the midnight indigo dark tokens", () => {
    const expected: Partial<Palette> = {
      background: "#161A2B",
      surface: "#20263B",
      surfaceRaised: "#2B3350",
      input: "#111524",
      tabBar: "#111524",
      onAccent: "#111524",
      border: "#39425F",
      borderStrong: "#6F7AA6",
      text: "#ECEAF4",
      textMuted: "#A9B0CC",
      tabInactive: "#8089AB",
      success: "#6FD08C",
      danger: "#FF8A80",
      warning: "#F4C95D",
      gold: "#FFD166",
    };
    expect(Colors.dark).toEqual(expect.objectContaining(expected));
  });
});

describe("dark text contrast (WCAG AA 4.5:1)", () => {
  const surfaces: (keyof Palette)[] = ["background", "surface", "surfaceRaised"];
  const textKeys: (keyof Palette)[] = ["text", "textMuted", "ink", "inkSoft"];

  for (const text of textKeys) {
    for (const surface of surfaces) {
      it(`${text} on ${surface} is at least 4.5:1`, () => {
        const ratio = contrast(Colors.dark[text], Colors.dark[surface]);
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
