import { renderHook } from "@testing-library/react-native";
import Colors, { Palette } from "@/constants/Colors";
import { useColorScheme } from "@/components/useColorScheme";
import { useThemedStyles } from "@/components/useTheme";

jest.mock("@/components/useColorScheme", () => ({ useColorScheme: jest.fn(() => "light") }));
jest.mock("@/contexts/SeasonContext", () => ({
  useSeason: () => ({ season: "winter", seasonColor: "#4A8FB5", seasonDarkColor: "#2E6A8A" }),
}));

const mockedScheme = useColorScheme as jest.Mock;
const makeTestStyles = (colors: Palette) => ({ card: colors.surface });

describe("useThemedStyles", () => {
  afterEach(() => mockedScheme.mockReset().mockReturnValue("light"));

  it("builds the styles from the active palette", () => {
    const { result } = renderHook(() => useThemedStyles(makeTestStyles));
    expect(result.current.card).toBe(Colors.light.surface);
  });

  it("rebuilds the styles when the scheme changes", () => {
    const { result, rerender } = renderHook(() => useThemedStyles(makeTestStyles));
    mockedScheme.mockReturnValue("dark");
    rerender({});
    expect(result.current.card).toBe(Colors.dark.surface);
  });

  it("keeps the same object while the scheme stays put", () => {
    const { result, rerender } = renderHook(() => useThemedStyles(makeTestStyles));
    const first = result.current;
    rerender({});
    expect(result.current).toBe(first);
  });
});
