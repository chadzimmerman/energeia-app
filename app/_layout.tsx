import FontAwesome from "@expo/vector-icons/FontAwesome";
import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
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
  isRecoveryExchange,
  parseAuthCallback,
} from "@/utils/authLinks";
import { checkMinVersion } from "@/utils/versionCheck";
import ForceUpdateModal from "@/components/ForceUpdateModal";
import { SeasonProvider } from "@/contexts/SeasonContext";
import { installDevAssetUrlFix } from "@/utils/devAssetUrls";
import { RecoveryProvider, useRecovery } from "@/contexts/RecoveryContext";
import Colors from "@/constants/Colors";
import { applyStoredAppearance } from "@/utils/appearance";

export { ErrorBoundary } from "expo-router";

export const unstable_settings = {
  initialRouteName: "(tabs)",
};

// Navigation chrome for each scheme. Light is the stock DefaultTheme, unchanged.
const NAV_THEMES = {
  light: DefaultTheme,
  dark: {
    ...DarkTheme,
    colors: {
      ...DarkTheme.colors,
      primary: Colors.dark.tint,
      background: Colors.dark.background,
      card: Colors.dark.tabBar,
      text: Colors.dark.text,
      border: Colors.dark.border,
    },
  },
};

// Prevent the splash screen from auto-hiding before we're ready.
SplashScreen.preventAutoHideAsync();
installDevAssetUrlFix();

export default function RootLayout() {
  const [loaded, fontError] = useFonts({
    SpaceMono: require("../assets/fonts/SpaceMono-Regular.ttf"),
    ...FontAwesome.font,
  });
  // The tutorial's pixel font. Not part of the splash gate: until it loads, the
  // tutorial falls back to the system font.
  useFonts({
    PressStart2P_400Regular: require("../assets/fonts/PressStart2P_400Regular.ttf"),
  });

  // Run the session + version checks in parallel with font loading so the
  // splash hides only when ALL three are done — no blank screen in between.
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [versionOk, setVersionOk] = useState<boolean | undefined>(undefined);
  // The saved Appearance choice is applied before the first screen paints.
  const [appearanceReady, setAppearanceReady] = useState(false);

  useEffect(() => {
    if (fontError) throw fontError;
  }, [fontError]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });
    checkMinVersion().then(setVersionOk);
    applyStoredAppearance().finally(() => setAppearanceReady(true));
  }, []);

  // Hide the splash only once fonts, session, and version check are all ready.
  useEffect(() => {
    if (loaded && session !== undefined && versionOk !== undefined && appearanceReady) {
      SplashScreen.hideAsync();
    }
  }, [loaded, session, versionOk, appearanceReady]);

  if (!loaded || session === undefined || versionOk === undefined) {
    return null; // Splash stays visible while any check is still pending
  }

  return (
    <SeasonProvider>
      <RecoveryProvider>
        <RootLayoutNav initialSession={session} />
      </RecoveryProvider>
      <ForceUpdateModal visible={versionOk === false} />
    </SeasonProvider>
  );
}

const reportLinkFailure = () => Alert.alert("Link Did Not Work", LINK_FAILURE);

function RootLayoutNav({ initialSession }: { initialSession: Session | null }) {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const segments = useSegments();
  const navigationState = useRootNavigationState();

  // Start from the known initial session; onAuthStateChange handles updates.
  const [session, setSession] = useState<Session | null>(initialSession);
  const { isRecovering, startRecovery, endRecovery } = useRecovery();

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
        startRecovery();
      } else if (event === "SIGNED_OUT") {
        endRecovery();
      }
    });
    return () => subscription.unsubscribe();
  }, [startRecovery, endRecovery]);

  // Handle email links for signup confirmation and password reset. They arrive
  // as energeiaapp://auth/callback?code=... because the client pins PKCE, and
  // onAuthStateChange picks up the resulting session.
  useEffect(() => {
    const handleAuthUrl = async (url: string) => {
      const callback = parseAuthCallback(url);
      if (!callback) return;

      // Say so when a link fails, or the user is left staring at the login
      // screen with no idea why.
      if (!callback.code) {
        reportLinkFailure();
        return;
      }

      const { data, error } = await supabase.auth.exchangeCodeForSession(callback.code);
      if (error) {
        reportLinkFailure();
      } else if (isRecoveryExchange(data)) {
        startRecovery();
      }
    };

    // Cold-start: app was opened directly from the link
    Linking.getInitialURL().then((url) => {
      if (url) handleAuthUrl(url);
    });

    // Warm-start: app was already open and received the link
    const sub = Linking.addEventListener("url", ({ url }) => handleAuthUrl(url));
    return () => sub.remove();
  }, [startRecovery]);

  useEffect(() => {
    // Wait until the navigator is ready
    if (!navigationState?.key) return;

    const target = authRedirect(!!session, isRecovering, segments[0]);
    if (target) router.replace(target);
  }, [session, isRecovering, segments, navigationState?.key, router]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={colorScheme === "dark" ? NAV_THEMES.dark : NAV_THEMES.light}>
        {/* Dark only: light status-bar text. Light keeps the phone's default, as before. */}
        {colorScheme === "dark" && <StatusBar style="light" />}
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
