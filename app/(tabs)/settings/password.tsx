import type { Palette } from "@/constants/Colors";
import { useTheme, useThemedStyles } from "@/components/useTheme";
import { changePassword } from "@/utils/changePassword";
import { checkNewPassword } from "@/utils/passwordPolicy";
import { useSeason } from "@/contexts/SeasonContext";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

export default function PasswordScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { seasonColor } = useSeason();
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!current || !next || !confirm) {
      Alert.alert("Missing Fields", "Please fill out all fields.");
      return;
    }
    const check = checkNewPassword(next, confirm);
    if (!check.valid) {
      Alert.alert("Invalid Password", check.error);
      return;
    }

    setSaving(true);
    try {
      if (!(await changePassword(current, next))) {
        Alert.alert("Incorrect Password", "Your current password is wrong.");
        return;
      }

      Alert.alert("Updated", "Your password has been changed.", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>Current Password</Text>
        <View style={styles.inputCard}>
          <TextInput
            style={styles.input}
            value={current}
            onChangeText={setCurrent}
            placeholder="Enter current password"
            placeholderTextColor={colors.hint}
            secureTextEntry
            autoFocus
          />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>New Password</Text>
        <View style={styles.inputCard}>
          <TextInput
            style={[styles.input, styles.inputBorder]}
            value={next}
            onChangeText={setNext}
            placeholder="At least 8 characters"
            placeholderTextColor={colors.hint}
            secureTextEntry
          />
          <TextInput
            style={styles.input}
            value={confirm}
            onChangeText={setConfirm}
            placeholder="Confirm new password"
            placeholderTextColor={colors.hint}
            secureTextEntry
          />
        </View>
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
          <Text style={styles.saveButtonText}>Update Password</Text>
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
      marginBottom: 24,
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
    inputBorder: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.divider,
    },
    saveButton: {
      borderRadius: 12,
      paddingVertical: 16,
      alignItems: "center",
      marginTop: 8,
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
