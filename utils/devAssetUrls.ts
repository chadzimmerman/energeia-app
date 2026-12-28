/**
 * Development only: makes images with spaces in their file names load from Metro.
 *
 * Metro serves images at addresses like `.../grand%20finale/fin_splash winter.png`.
 * The folder part is encoded but the file name is not. When iOS gets an address with
 * a raw space it re-encodes the whole string, `%2F` becomes `%252F`, and Metro
 * answers 404. Encoding the spaces first gives iOS a valid address to leave alone.
 *
 * Release builds embed their images and never use these addresses.
 */
type Resolved = { uri?: string } & Record<string, unknown>;
type Resolver = { defaultAsset: () => Resolved };
type ResolveAssetSource = {
  setCustomSourceTransformer: (transformer: (resolver: Resolver) => Resolved) => void;
};

export function encodeSpaces(uri: string): string {
  return uri.replace(/ /g, "%20");
}

export function installDevAssetUrlFix(): void {
  if (!__DEV__) return;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const loaded = require("react-native/Libraries/Image/resolveAssetSource");
  const resolveAssetSource: ResolveAssetSource = loaded.default ?? loaded;
  resolveAssetSource.setCustomSourceTransformer((resolver) => {
    const source = resolver.defaultAsset();
    return typeof source.uri === "string" ? { ...source, uri: encodeSpaces(source.uri) } : source;
  });
}
