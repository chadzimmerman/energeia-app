import type { Palette } from "@/constants/Colors";
import { useThemedStyles } from "@/components/useTheme";
import { Screen, Text, View } from "@/components/Themed";
import { supabase } from "@/utils/supabase";
import { resolveCharacterImage } from "@/utils/resolveCharacterImage";
import { useProfile } from "@/contexts/ProfileContext";
import { useSeason } from "@/contexts/SeasonContext";
import TutorialOverlay, { resetTutorial } from "@/components/TutorialOverlay";
import { useNavigation } from "@react-navigation/native";
import { useFocusEffect } from "expo-router";
import {
  APPEARANCE_CHOICES,
  AppearanceChoice,
  loadAppearanceChoice,
  setAppearanceChoice,
} from "@/utils/appearance";
import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  ImageSourcePropType,
  Linking,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
} from "react-native";

// --- EXPORT THE STACK OPTIONS HERE ---
export const options = {
  title: "Settings",
  headerShown: false,
};

interface Profile {
  username: string;
  handle: string;
  level: number;
  player_class: string;
  character_image_path: string;
}

const CLASS_HUB_LABEL: Record<string, string> = {
  monk: "Monastery",
  noble: "Court",
  fighter: "Barracks",
};

// Takes the label rather than reading the clock, so the badge text tracks the
// season the same way its background colour does. Computing it at module scope
// froze the word "Summer" onto an autumn-coloured badge.
const makeSettingsSections = (seasonBadgeLabel: string) => [
  {
    title: null, // Corresponds to Skills, Stats, Achievements in the image
    items: [
      {
        id: "achievements",
        label: "Achievements",
        action: "navigate",
      },
      { id: "monastery", label: "Monastery", action: "navigate" },
      { id: "journey", label: "Journey", action: "navigate" },
    ],
  },
  {
    title: "Town",
    items: [
      { id: "market", label: "Market", action: "navigate" },
      {
        id: "seasonal-stories",
        label: "Seasonal Stories",
        badge: seasonBadgeLabel,
        action: "navigate",
      },
      { id: "stable", label: "Stable", action: "navigate" },
    ],
  },
  {
    title: "Settings",
    items: [
      { id: "appearance", label: "Appearance", action: "navigate" },
      { id: "tutorial", label: "Replay Tutorial", action: "navigate" },
      { id: "about", label: "About", action: "navigate" },
      { id: "subscription", label: "Subscription", action: "navigate" },
      { id: "restore-purchases", label: "Restore Purchases", action: "navigate" },
      { id: "privacy-policy", label: "Privacy Policy", action: "navigate" },
      { id: "username", label: "Username", action: "navigate" },
      { id: "password", label: "Password", action: "navigate" },
    ],
  },
];

const cautionSection = [
  {
    title: "Caution",
    items: [
      { id: "logout", label: "Logout", action: "navigate" },
      { id: "deleteAccount", label: "Delete Account", action: "navigate" },
    ],
  },
];

// --- Component 1: Dynamic User Header ---
const UserHeader = ({
  profile,
  equippedCharacterSet,
  equippedOverlays,
}: {
  profile: Profile;
  equippedCharacterSet: ImageSourcePropType | null;
  equippedOverlays: ImageSourcePropType[];
}) => {
  const headerStyles = useThemedStyles(makeHeaderStyles);
  const { seasonColor } = useSeason();

  return (
    <View style={[headerStyles.headerContainer, { backgroundColor: seasonColor }]}>
      <View style={headerStyles.userInfo}>
        <View style={headerStyles.avatarContainer}>
          <Image
            source={equippedCharacterSet ?? resolveCharacterImage(profile.character_image_path)}
            style={headerStyles.avatar}
            resizeMode="contain"
          />
          {equippedOverlays.map((src, i) => (
            <Image
              key={i}
              source={src}
              style={[headerStyles.avatar, headerStyles.avatarOverlay]}
              resizeMode="contain"
            />
          ))}
        </View>
        <View style={headerStyles.textContainer}>
          <Text style={headerStyles.name}>{profile.username}</Text>
          {/* Fallback to @username if handle is null */}
          <Text style={headerStyles.username}>
            @{profile.handle || profile.username.toLowerCase().replace(/\s/g, "")}
          </Text>
        </View>
      </View>
      <View style={headerStyles.iconRow}>
        <Text style={headerStyles.levelBadge}>
          Lv. {profile.level} {profile.player_class}
        </Text>
      </View>
    </View>
  );
};

// --- Component 2: Settings Section (Grouped List) ---
const APPEARANCE_LABEL: Record<AppearanceChoice, string> = {
  system: "System",
  light: "Light",
  dark: "Dark",
};

// Lists the three choices and applies the one picked. System follows the phone.
const openAppearancePicker = async () => {
  const current = await loadAppearanceChoice();
  Alert.alert("Appearance", `Currently: ${APPEARANCE_LABEL[current]}`, [
    ...APPEARANCE_CHOICES.map((choice) => ({
      text: APPEARANCE_LABEL[choice],
      onPress: () => void setAppearanceChoice(choice),
    })),
    { text: "Cancel", style: "cancel" as const },
  ]);
};

const SettingsSection = ({
  section,
  navigation,
  onTutorial,
}: {
  section: any;
  navigation: any;
  onTutorial?: () => void;
}) => {
  const sectionStyles = useThemedStyles(makeSectionStyles);
  const { seasonColor } = useSeason();

  const handlePress = (itemId: string) => {
    if (itemId === "tutorial") {
      onTutorial?.();
    } else if (itemId === "appearance") {
      openAppearancePicker();
    } else if (itemId === "privacy-policy") {
      Linking.openURL("https://chadzimmerman.github.io/energeia-app/privacy.html");
    } else if (itemId === "restore-purchases") {
      Alert.alert(
        "Restore Purchases",
        "If you have an active subscription, it will be restored automatically when you log in. If you're still having trouble, please contact us at chadzimmerman.codes@gmail.com.",
        [{ text: "OK" }],
      );
    } else if (
      [
        "about",
        "market",
        "achievements",
        "seasonal-stories",
        "stable",
        "subscription",
        "username",
        "password",
        "monastery",
        "journey",
      ].includes(itemId)
    ) {
      navigation.navigate(itemId);
    } else {
      Alert.alert(
        "Coming Soon",
        "This feature is currently in development and will be available in a future update.",
      );
    }
  };

  return (
    <View style={sectionStyles.sectionContainer}>
      {section.title && <Text style={sectionStyles.sectionTitle}>{section.title}</Text>}
      <View style={sectionStyles.list}>
        {section.items.map((item: any, index: number) => (
          <TouchableOpacity
            key={item.id}
            style={[
              sectionStyles.item,
              index < section.items.length - 1 && sectionStyles.separator,
            ]}
            onPress={() => handlePress(item.id)}
          >
            <Text style={sectionStyles.label}>{item.label}</Text>
            {item.badge && (
              <View style={[sectionStyles.badge, { backgroundColor: seasonColor }]}>
                <Text style={sectionStyles.badgeText}>{item.badge}</Text>
              </View>
            )}
            <Text style={sectionStyles.arrow}>&gt;</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
};

// --- Component 3: Caution Section ---
const CautionSection = ({
  section,
  onTutorial,
  onAccountDeleted,
}: {
  section: any;
  onTutorial?: () => void;
  onAccountDeleted: () => Promise<void>;
}) => {
  const sectionStyles = useThemedStyles(makeSectionStyles);
  const handleCautionPress = async (itemId: string) => {
    if (itemId === "logout") {
      Alert.alert("Log Out", "Are you sure you want to log out?", [
        { text: "Cancel", style: "cancel" },
        {
          text: "Log Out",
          style: "destructive",
          onPress: async () => {
            await supabase.auth.signOut();
          },
        },
      ]);
    } else if (itemId === "deleteAccount") {
      Alert.alert(
        "Delete Account",
        "This will permanently delete your account and all your progress. This cannot be undone.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Delete My Account",
            style: "destructive",
            onPress: async () => {
              try {
                const { error } = await supabase.rpc("delete_user");
                if (error) throw error;
                await onAccountDeleted();
                // Local scope clears the stored session even when the network is down.
                const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
                if (signOutError) console.warn("Local sign-out failed:", signOutError.message);
                // onAuthStateChange in _layout.tsx redirects to /login
              } catch (e: any) {
                Alert.alert("Error", e.message);
              }
            },
          },
        ],
      );
    } else if (itemId === "tutorial") {
      onTutorial?.();
    } else {
      Alert.alert(
        "Coming Soon",
        "This feature is currently in development and will be available in a future update.",
      );
    }
  };

  return (
    <View style={sectionStyles.sectionContainer}>
      {section.title && <Text style={sectionStyles.sectionTitle}>{section.title}</Text>}
      <View style={sectionStyles.list}>
        {section.items.map((item: any, index: number) => (
          <TouchableOpacity
            key={item.id}
            style={[
              sectionStyles.cautionItem,
              index < section.items.length - 1 && sectionStyles.separator,
            ]}
            onPress={() => handleCautionPress(item.id)}
          >
            <Text style={sectionStyles.cautionLabel}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
};

// --- Main Screen Component ---
export default function SettingsTabScreen() {
  const styles = useThemedStyles(makeStyles);
  const { season } = useSeason();
  const settingsSections = useMemo(
    () => makeSettingsSections(season.charAt(0).toUpperCase() + season.slice(1)),
    [season],
  );

  const navigation = useNavigation();
  const [profile, setProfile] = useState<Profile | null>(null);
  const { equippedCharacterSet, equippedOverlays } = useProfile();
  const [loading, setLoading] = useState(true);
  const [isTutorialVisible, setIsTutorialVisible] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);

  const fetchSettingsProfile = useCallback(async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user) return;
      setUserId(session.user.id);

      const { data, error } = await supabase
        .from("profiles")
        .select("username, handle, level, player_class, character_image_path")
        .eq("id", session.user.id)
        .single();

      if (error) throw error;
      setProfile(data);
    } catch (e) {
      console.error("Settings fetch error:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchSettingsProfile();
    }, [fetchSettingsProfile]),
  );

  if (loading) return <ActivityIndicator style={{ flex: 1 }} />;
  if (!profile) return <Text>Error loading profile</Text>;

  return (
    <Screen style={styles.container}>
      <UserHeader
        profile={profile}
        equippedCharacterSet={equippedCharacterSet}
        equippedOverlays={equippedOverlays}
      />
      <ScrollView style={styles.listContainer}>
        {settingsSections.map((section, index) => (
          <SettingsSection
            key={index}
            section={{
              ...section,
              items: section.items.map((item) =>
                item.id === "monastery"
                  ? {
                      ...item,
                      label: CLASS_HUB_LABEL[profile.player_class?.toLowerCase()] ?? "Monastery",
                    }
                  : item,
              ),
            }}
            navigation={navigation}
            onTutorial={() => setIsTutorialVisible(true)}
          />
        ))}
        {cautionSection.map((section, index) => (
          <CautionSection
            key={`caution-${index}`}
            section={section}
            onTutorial={() => {
              if (userId) resetTutorial(userId).then(() => setIsTutorialVisible(true));
            }}
            // The tutorial flag is stored under the player's id.
            onAccountDeleted={async () => {
              if (userId) await resetTutorial(userId);
            }}
          />
        ))}
      </ScrollView>
      <TutorialOverlay
        visible={isTutorialVisible}
        onDismiss={() => setIsTutorialVisible(false)}
        userId={userId ?? ""}
      />
    </Screen>
  );
}

const makeHeaderStyles = (colors: Palette) =>
  StyleSheet.create({
    headerContainer: {
      width: "100%",
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      padding: 15,
      paddingTop: 40, // Adjust for status bar/notch
    },
    userInfo: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: "transparent",
    },
    avatarContainer: {
      width: 50,
      height: 50,
      marginRight: 10,
      position: "relative",
      borderRadius: 10,
      overflow: "hidden",
      borderWidth: 2,
      borderColor: colors.surface,
      backgroundColor: colors.surface,
      alignItems: "center",
      justifyContent: "center",
    },
    avatarOverlay: {
      position: "absolute",
      top: 0,
      left: 0,
      width: 44,
      height: 44,
      backgroundColor: "transparent",
    },
    avatar: {
      width: 44,
      height: 44,
    },
    textContainer: {
      // Add background color here if not using Themed.View for this section
      backgroundColor: "transparent",
    },
    name: {
      fontSize: 16,
      fontWeight: "bold",
      color: "#ffffff",
    },
    username: {
      fontSize: 14,
      color: "#DCDCDC",
    },
    iconRow: {
      flexDirection: "row",
      backgroundColor: "transparent",
    },
    icon: {
      fontSize: 20,
      color: "#ffffff",
      marginLeft: 15,
    },
    levelBadge: {
      fontSize: 12,
      fontWeight: "bold",
      color: "#ffffff",
      backgroundColor: "rgba(255,255,255,0.2)",
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 10,
    },
  });

const makeSectionStyles = (colors: Palette) =>
  StyleSheet.create({
    sectionContainer: {
      width: "100%",
      paddingHorizontal: 15,
      paddingVertical: 10,
    },
    sectionTitle: {
      fontSize: 14,
      fontWeight: "bold",
      color: colors.hint, // Light gray for section titles
      marginBottom: 5,
      textTransform: "uppercase",
    },
    list: {
      backgroundColor: colors.surface, // White background for the grouped list items
      borderRadius: 10,
      overflow: "hidden", // Ensures separator respects border radius
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.divider,
    },
    item: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingVertical: 12,
      paddingHorizontal: 15,
      backgroundColor: colors.surface, // Item background
    },
    separator: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.divider,
    },
    label: {
      fontSize: 16,
      flex: 1, // Allows it to take up available space
      color: colors.text,
    },
    badge: {
      borderRadius: 5,
      paddingHorizontal: 6,
      paddingVertical: 2,
      marginRight: 10,
    },
    badgeText: {
      color: "#FFFFFF",
      fontSize: 12,
      fontWeight: "bold",
    },
    arrow: {
      fontSize: 16,
      color: colors.hint,
      marginLeft: 10,
    },
    cautionItem: {
      // Override the default item styling for centering
      flexDirection: "row",
      justifyContent: "center", // Centers the text horizontally
      alignItems: "center",
      paddingVertical: 12,
      paddingHorizontal: 15,
      backgroundColor: colors.surface,
    },
    cautionLabel: {
      fontSize: 16,
      fontWeight: "bold", // Make text bold for emphasis
      color: "#FF0000", // Bright Red text color
    },
  });

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.surfaceMuted, // Light gray background for the whole screen
    },
    listContainer: {
      flex: 1,
      paddingTop: 5,
    },
  });
