import type { ImageSourcePropType } from "react-native";

/**
 * A remote image, if it is in this project's own public storage. Null for any
 * other address, so a value in the database cannot choose which server the app
 * contacts.
 *
 * The slash that ends the host is part of the comparison, so a longer host name
 * that merely starts the same way does not match.
 */
export const projectStorageImage = (url: string | null | undefined): ImageSourcePropType | null => {
  const projectUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  if (!url || !projectUrl) return null;
  const publicStorage = `${projectUrl.replace(/\/+$/, "")}/storage/v1/object/public/`;
  return url.startsWith(publicStorage) ? { uri: url } : null;
};

/**
 * The bundled image for a key from the database, or null. Own keys only: a
 * plain lookup of "constructor" would return a function.
 */
export const bundledImage = (
  images: Record<string, ImageSourcePropType>,
  key: string,
): ImageSourcePropType | null =>
  Object.prototype.hasOwnProperty.call(images, key) ? images[key] : null;
