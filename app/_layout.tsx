import FontAwesome from "@expo/vector-icons/FontAwesome";
import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { Session } from "@supabase/supabase-js";
import { useFonts } from "expo-font";
import { Stack, useRouter, useRootNavigationState, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import * as Linking from "expo-linking";
import { Alert } from "react-native";
import { useEffect, useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useColorScheme } from "@/components/useColorScheme";
import { supabase } from "@/utils/supabase";
import {
  LINK_FAILURE,
  authRedirect,
  isAuthCallback,
  parseAuthLink,
  type AuthLink,
} from "@/utils/authLinks";
import { checkMinVersion } from "@/utils/versionCheck";
import ForceUpdateModal from "@/components/ForceUpdateModal";
import { SeasonProvider } from "@/contexts/SeasonContext";

export { ErrorBoundary } from "expo-router";

export const unstable_settings = {
  initialRouteName: "(tabs)",
};

// Prevent the splash screen from auto-hiding before we're ready.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, fontError] = useFonts({
    SpaceMono: require("../assets/fonts/SpaceMono-Regular.ttf"),
    ...FontAwesome.font,
  });

  // Run the session + version checks in parallel with font loading so the
  // splash hides only when ALL three are done — no blank screen in between.
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [versionOk, setVersionOk] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    if (fontError) throw fontError;
  }, [fontError]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });
    checkMinVersion().then(setVersionOk);
  }, []);

  // Hide the splash only once fonts, session, and version check are all ready.
  useEffect(() => {
    if (loaded && session !== undefined && versionOk !== undefined) {
      SplashScreen.hideAsync();
    }
  }, [loaded, session, versionOk]);

  if (!loaded || session === undefined || versionOk === undefined) {
    return null; // Splash stays visible while any check is still pending
  }

  return (
    <SeasonProvider>
      <RootLayoutNav initialSession={session} />
      <ForceUpdateModal visible={versionOk === false} />
    </SeasonProvider>
  );
}

/** Exchanges a link for a session, which onAuthStateChange then picks up. */
const redeemAuthLink = (link: AuthLink) =>
  link.kind === "code"
    ? supabase.auth.exchangeCodeForSession(link.code)
    : supabase.auth.verifyOtp({ token_hash: link.tokenHash, type: link.type });

function RootLayoutNav({ initialSession }: { initialSession: Session | null }) {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const segments = useSegments();
  const navigationState = useRootNavigationState();

  // Start from the known initial session; onAuthStateChange handles updates.
  const [session, setSession] = useState<Session | null>(initialSession);
  // True between following a recovery link and saving the new password.
  const [isRecovering, setIsRecovering] = useState(false);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      // A recovery link signs the user in, but a session is not what they came
      // for. Send them somewhere they can actually set a new password — the
      // only other password UI asks for the current one, which is the thing
      // they have forgotten.
      if (event === "PASSWORD_RECOVERY") {
        setIsRecovering(true);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  // Handle deep links for email confirmation and password reset.
  // Supabase sends links in the form energeiaapp://auth/callback?token_hash=...&type=...
  // Handling it here lets onAuthStateChange pick up the session automatically.
  useEffect(() => {
    const handleAuthUrl = async (url: string) => {
      if (!isAuthCallback(url)) return;
      const link = parseAuthLink(Linking.parse(url).queryParams);
      if (!link) return;

      const { error } = await redeemAuthLink(link);
      if (error) {
        // Failing silently would leave the user staring at the login screen with
        // no idea why. An expired link and a link opened on a different device
        // from the one that requested it both land here.
        Alert.alert("Link Did Not Work", LINK_FAILURE[link.kind]);
      } else if (link.isRecovery) {
        setIsRecovering(true);
      }
    };

    // Cold-start: app was opened directly from the link
    Linking.getInitialURL().then((url) => {
      if (url) handleAuthUrl(url);
    });

    // Warm-start: app was already open and received the link
    const sub = Linking.addEventListener("url", ({ url }) => handleAuthUrl(url));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    // Wait until the navigator is ready
    if (!navigationState?.key) return;

    const target = authRedirect(!!session, isRecovering, segments[0]);
    if (target) router.replace(target);
  }, [session, isRecovering, segments, navigationState?.key, router]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
        <Stack>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="reset-password" options={{ headerShown: false }} />
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
          <Stack.Screen name="modal" options={{ presentation: "modal" }} />
        </Stack>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
