import { encodeSpaces, installDevAssetUrlFix } from "../devAssetUrls";

const mockSetTransformer = jest.fn();

jest.mock("react-native/Libraries/Image/resolveAssetSource", () => ({
  __esModule: true,
  default: {
    setCustomSourceTransformer: (...args: unknown[]) => mockSetTransformer(...args),
  },
}));

type Resolver = { defaultAsset: () => Record<string, unknown> };

function installedTransformer(): (resolver: Resolver) => Record<string, unknown> {
  installDevAssetUrlFix();
  return mockSetTransformer.mock.calls[0][0];
}

describe("encodeSpaces", () => {
  it("encodes every space and leaves the rest alone", () => {
    expect(
      encodeSpaces("http://h/assets/?unstable_path=.%2Fa%20b/fin splash winter.png?platform=ios"),
    ).toBe("http://h/assets/?unstable_path=.%2Fa%20b/fin%20splash%20winter.png?platform=ios");
  });

  it("returns an address without spaces unchanged", () => {
    expect(encodeSpaces("http://h/a/b.png")).toBe("http://h/a/b.png");
  });
});

describe("installDevAssetUrlFix", () => {
  beforeEach(() => mockSetTransformer.mockClear());

  it("registers a transformer that encodes the spaces in the resolved address", () => {
    const transform = installedTransformer();
    const result = transform({
      defaultAsset: () => ({ uri: "http://h/x/fin splash winter.png", width: 10, scale: 1 }),
    });
    expect(result).toEqual({ uri: "http://h/x/fin%20splash%20winter.png", width: 10, scale: 1 });
  });

  it("passes a source without a string address through untouched", () => {
    const transform = installedTransformer();
    const source = { width: 5, height: 5 };
    expect(transform({ defaultAsset: () => source })).toBe(source);
  });

  it("installs nothing outside development", () => {
    const original = (globalThis as { __DEV__?: boolean }).__DEV__;
    (globalThis as { __DEV__?: boolean }).__DEV__ = false;
    try {
      installDevAssetUrlFix();
    } finally {
      (globalThis as { __DEV__?: boolean }).__DEV__ = original;
    }
    expect(mockSetTransformer).not.toHaveBeenCalled();
  });
});
