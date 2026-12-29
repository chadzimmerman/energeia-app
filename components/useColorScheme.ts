import { useColorScheme as useRNColorScheme } from "react-native";
import { Scheme, getSystemScheme, resolveScheme } from "@/utils/colorScheme";

/** The effective scheme: the in-app override if set, otherwise the phone's own. */
export function useColorScheme(): Scheme {
  return resolveScheme(useRNColorScheme(), getSystemScheme());
}
