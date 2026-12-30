import type { Palette } from "@/constants/Colors";
import { useTheme, useThemedStyles } from "@/components/useTheme";
import { supabase } from "@/utils/supabase";
import { DUPLICATE_NAME_MESSAGE, isDuplicateNameError } from "@/utils/profileErrors";
import { editableMaxLength } from "@/utils/textLimits";
import { MAX_USERNAME_LENGTH, validateUsername } from "@/utils/username";
import { useSeason } from "@/contexts/SeasonContext";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

export default function UsernameScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { seasonColor } = useSeason();
  const router = useRouter();
  const [currentUsername, setCurrentUsername] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const load = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user) return;
      setUserId(session.user.id);

      const { data } = await supabase
        .from("profiles")
        .select("username")
        .eq("id", session.user.id)
        .single();

      if (data) {
        setCurrentUsername(data.username);
        setNewUsername(data.username);
      }
      setLoading(false);
    };
    load();
  }, []);

  const handleSave = async () => {
    if (newUsername.trim() === currentUsername) {
      router.back();
      return;
    }
    const name = validateUsername(newUsername);
    if (!name.valid) {
      Alert.alert(name.title, name.error);
      return;
    }

    setSaving(true);
    try {
      // No pre-check. A SELECT followed by an UPDATE cannot enforce uniqueness:
      // two players saving the same name at once both see it free, and the
      // query only finds anything if it can read other users' rows at all. The
      // unique indexes on lower(username) and lower(handle) are the authority,
      // so the write is the check.
      const { error } = await supabase
        .from("profiles")
        .update({ username: name.username, handle: name.handle })
        .eq("id", userId!);

      if (isDuplicateNameError(error)) {
        Alert.alert("Name Taken", DUPLICATE_NAME_MESSAGE);
        return;
      }
      if (error) throw error;

      Alert.alert("Updated", "Your username has been changed.", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <ActivityIndicator style={{ flex: 1 }} />;

  return (
    <View style={styles.container}>
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>NEW USERNAME</Text>
        <View style={styles.inputCard}>
          <TextInput
            style={styles.input}
            value={newUsername}
            onChangeText={setNewUsername}
            placeholder="Enter new username"
            placeholderTextColor={colors.hint}
            maxLength={editableMaxLength(MAX_USERNAME_LENGTH, newUsername)}
            autoCapitalize="words"
            autoCorrect={false}
            autoFocus
          />
        </View>
        <Text style={styles.hint}>
          Your handle will be @{newUsername.trim().toLowerCase().replace(/\s+/g, "_") || "…"}
        </Text>
      </View>

      <TouchableOpacity
        style={[
          styles.saveButton,
          { backgroundColor: seasonColor },
          saving && styles.saveButtonDisabled,
        ]}
        onPress={handleSave}
        disabled={saving}
      >
        {saving ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.saveButtonText}>Save Username</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.surfaceMuted,
      padding: 20,
    },
    section: {
      marginBottom: 30,
    },
    sectionLabel: {
      fontSize: 12,
      fontWeight: "bold",
      color: colors.caption,
      letterSpacing: 1.5,
      marginBottom: 8,
      textTransform: "uppercase",
    },
    inputCard: {
      backgroundColor: colors.surface,
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.divider,
      overflow: "hidden",
    },
    input: {
      paddingHorizontal: 16,
      paddingVertical: 14,
      fontSize: 16,
      color: colors.text,
    },
    hint: {
      fontSize: 13,
      color: colors.caption,
      marginTop: 8,
      marginLeft: 4,
    },
    saveButton: {
      borderRadius: 12,
      paddingVertical: 16,
      alignItems: "center",
    },
    saveButtonDisabled: {
      opacity: 0.5,
    },
    saveButtonText: {
      color: "#fff",
      fontSize: 16,
      fontWeight: "bold",
    },
  });
