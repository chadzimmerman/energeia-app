import type { Palette } from "@/constants/Colors";
import { useTheme } from "@/components/useTheme";
import { Screen, Text, View } from "@/components/Themed";
import Colors from "@/constants/Colors";
import { MAX_HABIT_TITLE_LENGTH, editableMaxLength } from "@/utils/textLimits";
import { supabase } from "@/utils/supabase";
import { useSeason } from "@/contexts/SeasonContext";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useMemo, useState } from "react";
import { Alert, Modal, Platform, StyleSheet, TextInput, TouchableOpacity } from "react-native";

interface Habit {
  id: string;
  title: string;
  is_positive: boolean;
  is_negative: boolean;
  streak_level: number;
  difficulty: number;
  reset_frequency: string;
}

interface HabitEditModalProps {
  isVisible: boolean;
  onClose: () => void;
  habitToEdit: Habit | null;
  onHabitChange: () => void;
}

const DIFFICULTIES = [
  { label: "Easy", value: 1, stars: 1 },
  { label: "Medium", value: 5, stars: 2 },
  { label: "Hard", value: 10, stars: 3 },
];

// Snap a 1-10 stored value to the nearest Easy/Medium/Hard tier
function snapDifficulty(value: number): number {
  if (value <= 3) return 1;
  if (value <= 7) return 5;
  return 10;
}

/** Whether the habit can be scored up, or down. A habit can be both. */
const SignToggle = ({
  label,
  icon,
  isActive,
  onToggle,
  styles,
}: {
  label: string;
  icon: "plus" | "minus";
  isActive: boolean;
  onToggle: () => void;
  styles: ReturnType<typeof makeStyles>;
}) => (
  <TouchableOpacity
    style={[styles.controlButton, isActive && styles.activeControl]}
    onPress={onToggle}
  >
    <FontAwesome name={icon} size={30} color={isActive ? "#fff" : Colors.light.tint} />
    <Text style={[styles.controlText, isActive && styles.activeControlText]}>{label}</Text>
  </TouchableOpacity>
);

export default function HabitEditModal({
  isVisible,
  onClose,
  habitToEdit,
  onHabitChange,
}: HabitEditModalProps) {
  const { seasonColor, seasonDarkColor } = useSeason();
  const { colors } = useTheme();
  const styles = useMemo(
    () => makeStyles(colors, seasonColor, seasonDarkColor),
    [colors, seasonColor, seasonDarkColor],
  );

  const [title, setTitle] = useState("");
  const [isPositive, setIsPositive] = useState(true);
  const [isNegative, setIsNegative] = useState(false);
  const [difficulty, setDifficulty] = useState(1);
  const [reset, setReset] = useState("Daily");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isVisible && habitToEdit) {
      setTitle(habitToEdit.title);
      setIsPositive(habitToEdit.is_positive);
      setIsNegative(habitToEdit.is_negative);
      setDifficulty(snapDifficulty(habitToEdit.difficulty));
      setReset(habitToEdit.reset_frequency ?? "Daily");
    } else if (isVisible && !habitToEdit) {
      setTitle("");
      setIsPositive(true);
      setIsNegative(false);
      setDifficulty(1);
      setReset("Daily");
    }
  }, [isVisible, habitToEdit]);

  if (!isVisible || !habitToEdit) {
    return null;
  }

  const handleSave = async () => {
    if (title.trim().length === 0) {
      Alert.alert("Error", "Habit title cannot be empty.");
      return;
    }
    if (!isPositive && !isNegative) {
      Alert.alert("Error", "A habit must be either Positive, Negative, or both.");
      return;
    }

    setIsSaving(true);
    try {
      const { error } = await supabase
        .from("user_habits")
        .update({
          title: title.trim(),
          is_positive: isPositive,
          is_negative: isNegative,
          difficulty: difficulty,
          reset_frequency: reset,
        })
        .eq("id", habitToEdit.id);

      if (error) throw error;

      onHabitChange();
      onClose();
    } catch (e: any) {
      console.error("Habit Update Error:", e.message);
      Alert.alert("Error Saving Habit", "Could not save changes. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      "Confirm Deletion",
      `Are you sure you want to delete the habit: "${habitToEdit.title}"? This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setIsSaving(true);
            try {
              const { error } = await supabase
                .from("user_habits")
                .delete()
                .eq("id", habitToEdit.id);

              if (error) throw error;

              onHabitChange();
              onClose();
            } catch (e: any) {
              console.error("Habit Delete Error:", e.message);
              Alert.alert("Error Deleting Habit", "Could not delete habit. Please try again.");
            } finally {
              setIsSaving(false);
            }
          },
        },
      ],
    );
  };

  return (
    <Modal animationType="slide" transparent={false} visible={isVisible} onRequestClose={onClose}>
      <Screen style={styles.container}>
        {/* 1. Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} disabled={isSaving}>
            <Text style={styles.headerAction}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Edit Habit</Text>
          <TouchableOpacity onPress={handleSave} disabled={isSaving}>
            <Text style={[styles.headerAction, styles.headerActionBold]}>
              {isSaving ? "Saving..." : "Save"}
            </Text>
          </TouchableOpacity>
        </View>

        {/* 2. Title Input */}
        <View style={styles.inputSection}>
          <TextInput
            value={title}
            onChangeText={setTitle}
            maxLength={editableMaxLength(MAX_HABIT_TITLE_LENGTH, title)}
            placeholder="Habit Title"
            placeholderTextColor="#D0C2F2"
            style={[styles.textInput, styles.titleInput]}
          />
        </View>

        {/* 3. Controls: Positive / Negative */}
        <View style={styles.controlSection}>
          <Text style={styles.sectionTitle}>CONTROLS</Text>
          <View style={styles.controlRow}>
            <SignToggle
              label="Positive"
              icon="plus"
              isActive={isPositive}
              onToggle={() => setIsPositive((prev) => !prev)}
              styles={styles}
            />
            <SignToggle
              label="Negative"
              icon="minus"
              isActive={isNegative}
              onToggle={() => setIsNegative((prev) => !prev)}
              styles={styles}
            />
          </View>
        </View>

        {/* 4. Reset Counter */}
        <View style={styles.controlSection}>
          <Text style={styles.sectionTitle}>RESET COUNTER</Text>
          <View style={styles.resetRow}>
            {["Daily", "Weekly", "Monthly"].map((option) => (
              <TouchableOpacity
                key={option}
                style={[styles.resetButton, reset === option && styles.activeReset]}
                onPress={() => setReset(option)}
              >
                <Text style={[styles.resetText, reset === option && styles.activeResetText]}>
                  {option}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* 5. Difficulty Selector */}
        <View style={styles.controlSection}>
          <Text style={styles.sectionTitle}>DIFFICULTY</Text>
          <View style={styles.difficultyRow}>
            {DIFFICULTIES.map((d) => {
              const isActive = difficulty === d.value;
              return (
                <TouchableOpacity
                  key={d.value}
                  style={styles.difficultyButton}
                  onPress={() => setDifficulty(d.value)}
                >
                  <Text style={styles.difficultyLabel}>{d.label}</Text>
                  <View style={styles.starContainer}>
                    {Array(d.stars)
                      .fill(0)
                      .map((_, i) => (
                        <FontAwesome
                          key={i}
                          name="star"
                          size={18}
                          color={isActive ? Colors.light.tint : "#DCDCDC"}
                          style={{ marginHorizontal: 1 }}
                        />
                      ))}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* 5. Danger Zone */}
        <View style={styles.controlSection}>
          <Text style={styles.sectionTitle}>DANGER ZONE</Text>
          <TouchableOpacity style={styles.deleteButton} onPress={handleDelete} disabled={isSaving}>
            <FontAwesome name="trash" size={16} color="#fff" />
            <Text style={styles.deleteButtonText}>Delete This Habit</Text>
          </TouchableOpacity>
        </View>

        <StatusBar style={Platform.OS === "ios" ? "light" : "auto"} />
      </Screen>
    </Modal>
  );
}

const makeStyles = (colors: Palette, seasonColor: string, seasonDarkColor: string) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.surfaceMuted,
    },

    // --- Header ---
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: seasonColor,
      paddingHorizontal: 15,
      paddingBottom: 15,
      paddingTop: Platform.OS === "ios" ? 55 : 15,
    },
    headerTitle: {
      color: "#fff",
      fontSize: 18,
      fontWeight: "bold",
    },
    headerAction: {
      color: "#fff",
      fontSize: 16,
      minWidth: 60,
    },
    headerActionBold: {
      fontWeight: "bold",
      textAlign: "right",
    },

    // --- Input Section ---
    inputSection: {
      paddingHorizontal: 15,
      paddingVertical: 15,
      backgroundColor: seasonColor,
    },
    textInput: {
      backgroundColor: seasonDarkColor,
      color: "#fff",
      borderRadius: 8,
      padding: 15,
      fontSize: 16,
    },
    titleInput: {
      height: 50,
    },

    // --- Controls Section ---
    controlSection: {
      paddingHorizontal: 15,
      paddingVertical: 10,
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: "bold",
      color: colors.hint,
      marginBottom: 8,
    },

    // Controls Row (Positive/Negative)
    controlRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      backgroundColor: colors.surface,
      borderRadius: 10,
      overflow: "hidden",
    },
    controlButton: {
      flex: 1,
      alignItems: "center",
      paddingVertical: 20,
      backgroundColor: colors.surface,
    },
    activeControl: {
      backgroundColor: Colors.light.tint,
    },
    controlText: {
      marginTop: 5,
      fontWeight: "600",
      color: Colors.light.tint,
    },
    activeControlText: {
      color: "#fff",
    },

    // Difficulty Row
    difficultyRow: {
      flexDirection: "row",
      justifyContent: "space-around",
      backgroundColor: colors.surface,
      borderRadius: 10,
      overflow: "hidden",
      paddingVertical: 10,
    },
    difficultyButton: {
      flex: 1,
      alignItems: "center",
      paddingVertical: 5,
    },
    difficultyLabel: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.inkSoft,
    },
    starContainer: {
      flexDirection: "row",
      marginTop: 4,
    },

    // Danger Zone
    deleteButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "#E74C3C",
      padding: 15,
      borderRadius: 10,
      gap: 8,
    },
    deleteButtonText: {
      fontSize: 16,
      fontWeight: "bold",
      color: "#fff",
    },
    resetRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      gap: 8,
    },
    resetButton: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.divider,
      alignItems: "center",
      backgroundColor: colors.surface,
    },
    activeReset: {
      backgroundColor: seasonColor,
      borderColor: seasonColor,
    },
    resetText: {
      fontSize: 14,
      color: colors.textMuted,
    },
    activeResetText: {
      color: "#fff",
      fontWeight: "600",
    },
  });
