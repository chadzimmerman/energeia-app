import type { Palette } from "@/constants/Colors";
import { useTheme } from "@/components/useTheme";
import { supabase } from "@/utils/supabase";
import { DUPLICATE_NAME_MESSAGE, isDuplicateNameError } from "@/utils/profileErrors";
import { resolveCharacterImage } from "@/utils/resolveCharacterImage";
import { MAX_USERNAME_LENGTH, validateUsername } from "@/utils/username";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { useSeason } from "@/contexts/SeasonContext";

type Gender = "male" | "female";
type PlayerClass = "Monk" | "Fighter" | "Noble";

const CLASS_OPTIONS: { id: PlayerClass; label: string; tagline: string; bonus: string }[] = [
  { id: "Monk", label: "Monk", tagline: "Prayer & fasting", bonus: "+10% XP from all habits" },
  { id: "Fighter", label: "Fighter", tagline: "Shield & sword", bonus: "+10% damage to bosses" },
  { id: "Noble", label: "Noble", tagline: "Wisdom & stewardship", bonus: "+10% Energeia earned" },
];

/** Whether the typed name is the one the player already has. */
async function isCurrentName(userId: string, typed: string): Promise<boolean> {
  const { data } = await supabase
    .from("profiles")
    .select("username")
    .eq("id", userId)
    .maybeSingle();
  return data?.username === typed.trim();
}

/**
 * The name columns to save, or null if the name was refused and the player told.
 *
 * A player choosing a class again may keep a name from before the current rules,
 * which leaves those columns as they are.
 */
async function nameColumns(userId: string, typed: string) {
  const name = validateUsername(typed);
  if (name.valid) return { username: name.username, handle: name.handle };
  if (await isCurrentName(userId, typed)) return {};
  Alert.alert(name.title, name.error);
  return null;
}

export default function OnboardingScreen() {
  const { seasonColor } = useSeason();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors, seasonColor), [colors, seasonColor]);

  const router = useRouter();
  const [gender, setGender] = useState<Gender>("male");
  const [selectedClass, setSelectedClass] = useState<PlayerClass | null>(null);
  const [username, setUsername] = useState("");
  const [saving, setSaving] = useState(false);

  const characterImageKey = selectedClass
    ? `${selectedClass.toLowerCase()}_${gender}`
    : `monk_${gender}`;

  const canBegin = !!selectedClass && username.trim().length > 0;

  const handleBegin = async () => {
    if (!canBegin) return;
    setSaving(true);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user) return;

      const name = await nameColumns(session.user.id, username);
      if (!name) return;

      const { error } = await supabase
        .from("profiles")
        .update({
          ...name,
          player_class: selectedClass,
          character_image_path: `${selectedClass!.toLowerCase()}_${gender}`,
        })
        .eq("id", session.user.id);

      // profiles.username and .handle carry unique indexes, so a name someone
      // already holds is rejected here. Onboarding used to only console.error,
      // which on the very first screen of the app meant "Begin Journey" did
      // nothing at all, with nothing on screen to explain why.
      if (isDuplicateNameError(error)) {
        Alert.alert("Name Taken", DUPLICATE_NAME_MESSAGE);
        return;
      }
      if (error) throw error;

      router.replace("/(tabs)");
    } catch (e: any) {
      console.error("Onboarding save error:", e.message);
      Alert.alert(
        "Could Not Save",
        "Something went wrong setting up your character. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      bounces={false}
      keyboardShouldPersistTaps="handled"
    >
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.appName}>Energe.ia</Text>
        <Text style={styles.subtitle}>Choose Your Path</Text>
      </View>

      {/* Character Preview */}
      <View style={styles.previewContainer}>
        <Image
          source={resolveCharacterImage(characterImageKey)}
          style={styles.characterImage}
          resizeMode="contain"
        />
      </View>

      {/* Username Input */}
      <Text style={styles.sectionLabel}>Your Name</Text>
      <View style={styles.inputWrapper}>
        <TextInput
          style={styles.input}
          placeholder="Enter your name..."
          placeholderTextColor="rgba(0,0,0,0.3)"
          value={username}
          onChangeText={setUsername}
          maxLength={MAX_USERNAME_LENGTH}
          autoCapitalize="words"
          autoCorrect={false}
        />
      </View>

      {/* Gender Toggle */}
      <Text style={styles.sectionLabel}>Your Character</Text>
      <View style={styles.genderRow}>
        <TouchableOpacity
          style={[styles.genderButton, gender === "male" && styles.genderButtonActive]}
          onPress={() => setGender("male")}
        >
          <Text
            style={[styles.genderButtonText, gender === "male" && styles.genderButtonTextActive]}
          >
            Boy
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.genderButton, gender === "female" && styles.genderButtonActive]}
          onPress={() => setGender("female")}
        >
          <Text
            style={[styles.genderButtonText, gender === "female" && styles.genderButtonTextActive]}
          >
            Girl
          </Text>
        </TouchableOpacity>
      </View>

      {/* Class Selection */}
      <Text style={styles.sectionLabel}>Choose Your Class</Text>
      <View style={styles.classRow}>
        {CLASS_OPTIONS.map((cls) => (
          <TouchableOpacity
            key={cls.id}
            style={[styles.classCard, selectedClass === cls.id && styles.classCardActive]}
            onPress={() => setSelectedClass(cls.id)}
          >
            <Text style={[styles.classLabel, selectedClass === cls.id && styles.classLabelActive]}>
              {cls.id === "Monk" && gender === "female" ? "Nun" : cls.label}
            </Text>
            <Text
              style={[styles.classTagline, selectedClass === cls.id && styles.classTaglineActive]}
            >
              {cls.tagline}
            </Text>
            <Text style={[styles.classBonus, selectedClass === cls.id && styles.classBonusActive]}>
              {cls.bonus}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Begin Button */}
      <TouchableOpacity
        style={[styles.beginButton, !canBegin && styles.beginButtonDisabled]}
        onPress={handleBegin}
        disabled={!canBegin || saving}
      >
        {saving ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.beginButtonText}>Begin Your Journey</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}
const makeStyles = (colors: Palette, PURPLE: string) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.surface,
    },
    content: {
      paddingBottom: 50,
      alignItems: "center",
    },
    header: {
      paddingTop: 70,
      paddingBottom: 20,
      alignItems: "center",
    },
    appName: {
      fontSize: 38,
      fontWeight: "bold",
      color: PURPLE,
      letterSpacing: 1,
    },
    subtitle: {
      fontSize: 16,
      color: colors.textSubtle,
      marginTop: 6,
      letterSpacing: 2,
      textTransform: "uppercase",
    },
    previewContainer: {
      width: 180,
      height: 180,
      backgroundColor: colors.paper,
      borderRadius: 90,
      borderWidth: 2,
      borderColor: PURPLE,
      alignItems: "center",
      justifyContent: "center",
      marginVertical: 20,
    },
    characterImage: {
      width: 150,
      height: 150,
    },
    inputWrapper: {
      width: "100%",
      paddingHorizontal: 24,
      marginBottom: 30,
    },
    input: {
      backgroundColor: colors.paper,
      borderWidth: 1.5,
      borderColor: colors.divider,
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingVertical: 14,
      fontSize: 16,
      color: "#1a1a1a",
    },
    genderRow: {
      flexDirection: "row",
      gap: 12,
      marginBottom: 30,
    },
    genderButton: {
      paddingHorizontal: 32,
      paddingVertical: 10,
      borderRadius: 999,
      borderWidth: 1.5,
      borderColor: "rgba(0,0,0,0.18)",
    },
    genderButtonActive: {
      backgroundColor: PURPLE,
      borderColor: PURPLE,
    },
    genderButtonText: {
      color: colors.caption,
      fontSize: 16,
      fontWeight: "600",
    },
    genderButtonTextActive: {
      color: "#fff",
    },
    sectionLabel: {
      fontSize: 13,
      fontWeight: "bold",
      color: colors.textSubtle,
      textTransform: "uppercase",
      letterSpacing: 2,
      marginBottom: 12,
      alignSelf: "flex-start",
      paddingHorizontal: 24,
    },
    classRow: {
      flexDirection: "row",
      gap: 10,
      paddingHorizontal: 20,
      marginBottom: 36,
    },
    classCard: {
      flex: 1,
      paddingVertical: 16,
      paddingHorizontal: 8,
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: colors.divider,
      alignItems: "center",
      backgroundColor: colors.paper,
    },
    classCardActive: {
      borderColor: PURPLE,
      backgroundColor: colors.surfaceMuted,
    },
    classLabel: {
      fontSize: 15,
      fontWeight: "bold",
      color: colors.inkSoft,
      marginBottom: 4,
    },
    classLabelActive: {
      color: PURPLE,
    },
    classTagline: {
      fontSize: 11,
      color: colors.hint,
      textAlign: "center",
      marginBottom: 6,
    },
    classTaglineActive: {
      color: colors.textMuted,
    },
    classBonus: {
      fontSize: 10,
      color: colors.hint,
      textAlign: "center",
      fontStyle: "italic",
    },
    classBonusActive: {
      color: "#A06E00",
    },
    beginButton: {
      backgroundColor: PURPLE,
      paddingVertical: 16,
      paddingHorizontal: 60,
      borderRadius: 12,
      alignItems: "center",
    },
    beginButtonDisabled: {
      backgroundColor: "#ccc",
    },
    beginButtonText: {
      color: "#fff",
      fontSize: 18,
      fontWeight: "bold",
    },
  });
