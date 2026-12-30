import type { Palette } from "@/constants/Colors";
import { useTheme } from "@/components/useTheme";
import { Screen, Text, View } from "@/components/Themed";
import Colors from "@/constants/Colors"; // Assuming you have a Colors file
import { MAX_HABIT_TITLE_LENGTH, MAX_NOTES_LENGTH } from "@/utils/textLimits";
import { supabase } from "@/utils/supabase";
import { useSeason } from "@/contexts/SeasonContext";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { Stack, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useMemo } from "react";
import { Platform, StyleSheet, TextInput, TouchableOpacity } from "react-native";

// --- Constants for Difficulty and Reset Counter ---
const DIFFICULTIES = [
  { label: "Easy", value: 1, icon: "star-o", stars: 1 },
  { label: "Medium", value: 5, icon: "star", stars: 2 },
  { label: "Hard", value: 10, icon: "star", stars: 3 },
];

const RESET_OPTIONS = ["Daily", "Weekly", "Monthly"];

export default function ModalScreen() {
  const { seasonColor, seasonDarkColor } = useSeason();
  const { colors } = useTheme();
  const styles = useMemo(
    () => makeStyles(colors, seasonColor, seasonDarkColor),
    [colors, seasonColor, seasonDarkColor],
  );

  const [title, setTitle] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [isPositive, setIsPositive] = React.useState(true); // Start with positive selected
  const [isNegative, setIsNegative] = React.useState(false);
  const [reset, setReset] = React.useState("Weekly");
  const [difficulty, setDifficulty] = React.useState(1);

  async function createHabit() {
    if (!title.trim()) {
      alert("Title is required.");
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      alert("You must be logged in.");
      return;
    }

    const { error } = await supabase.from("user_habits").insert([
      {
        user_id: user.id,
        title,
        notes,
        is_positive: isPositive,
        is_negative: isNegative,
        difficulty: difficulty,
        reset_frequency: reset,
        streak_count: 0,
        streak_level: 1,
      },
    ]);

    if (error) {
      console.log("Supabase insert error:", error);
      alert("Failed to create habit.");
      return;
    }

    router.back();
  }

  return (
    <Screen style={styles.container}>
      {/* 1. Header Navigation Options */}
      <Stack.Screen
        options={{
          title: "New Habit",
          headerLeft: () => (
            <TouchableOpacity
              onPress={() => router.back()}
              style={{ paddingHorizontal: 12, paddingVertical: 6 }}
            >
              <Text style={{ color: "#fff", fontSize: 16 }}>Cancel</Text>
            </TouchableOpacity>
          ),
          headerRight: () => (
            <TouchableOpacity
              onPress={createHabit}
              style={{ paddingHorizontal: 12, paddingVertical: 6 }}
            >
              <Text
                style={{
                  color: "#fff",
                  fontSize: 16,
                  fontWeight: "bold",
                }}
              >
                Create
              </Text>
            </TouchableOpacity>
          ),
          headerStyle: {
            backgroundColor: seasonColor,
          },
          headerTintColor: "#fff", // White text
          headerTitleStyle: {
            fontWeight: "bold",
          },
        }}
      />

      {/* 2. Title and Notes Inputs */}
      <View style={styles.inputSection}>
        <TextInput
          value={title}
          onChangeText={setTitle}
          maxLength={MAX_HABIT_TITLE_LENGTH}
          placeholder="Title"
          placeholderTextColor="#D0C2F2"
          style={[styles.textInput, styles.titleInput]}
        />

        <TextInput
          value={notes}
          onChangeText={setNotes}
          maxLength={MAX_NOTES_LENGTH}
          placeholder="Notes"
          placeholderTextColor="#D0C2F2"
          style={styles.textInput}
          multiline={true}
        />
      </View>

      {/* 3. Controls: Positive / Negative */}
      <View style={styles.controlSection}>
        <Text style={styles.sectionTitle}>CONTROLS</Text>
        <View style={styles.controlRow}>
          {/* POSITIVE BUTTON */}
          <TouchableOpacity
            style={[styles.controlButton, isPositive && styles.activeControl]}
            // ✅ Toggle only the isPositive state
            onPress={() => setIsPositive((prev) => !prev)}
          >
            <FontAwesome
              name="plus"
              size={30}
              // Style based on isPositive
              color={isPositive ? "#fff" : Colors.light.tint}
            />
            <Text style={[styles.controlText, isPositive && styles.activeControlText]}>
              Positive
            </Text>
          </TouchableOpacity>

          {/* NEGATIVE BUTTON */}
          <TouchableOpacity
            style={[styles.controlButton, isNegative && styles.activeControl]}
            // ✅ Toggle only the isNegative state
            onPress={() => setIsNegative((prev) => !prev)}
          >
            <FontAwesome
              name="minus"
              size={30}
              // Style based on isNegative
              color={isNegative ? "#fff" : Colors.light.tint}
            />
            <Text style={[styles.controlText, isNegative && styles.activeControlText]}>
              Negative
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 4. Reset Counter */}
      <View style={styles.controlSection}>
        <Text style={styles.sectionTitle}>RESET COUNTER</Text>
        <View style={styles.resetRow}>
          {RESET_OPTIONS.map((option) => (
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
            // Check if the current difficulty button is the one selected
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
                        name="star" // All stars are filled stars in this view
                        size={18}
                        // 🎯 CHANGE 2: Highlight stars based ONLY on whether this button is active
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

      <StatusBar style={Platform.OS === "ios" ? "light" : "auto"} />
    </Screen>
  );
}

// app/modal.tsx - Place these styles at the bottom
const makeStyles = (colors: Palette, seasonColor: string, seasonDarkColor: string) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.surfaceMuted, // Light gray background
    },

    // --- Input Section ---
    inputSection: {
      paddingHorizontal: 15,
      paddingTop: 20,
      backgroundColor: seasonColor,
    },
    textInput: {
      backgroundColor: seasonDarkColor,
      color: "#fff",
      borderRadius: 8,
      padding: 15,
      fontSize: 16,
      marginBottom: 10,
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
      backgroundColor: Colors.light.tint, // Active color (Purple tint)
    },
    controlText: {
      marginTop: 5,
      fontWeight: "600",
      color: Colors.light.tint,
    },
    activeControlText: {
      color: "#fff",
    },

    // Reset Counter Row
    resetRow: {
      flexDirection: "row",
      justifyContent: "space-around",
      backgroundColor: colors.surface,
      borderRadius: 10,
      overflow: "hidden",
    },
    resetButton: {
      flex: 1,
      alignItems: "center",
      paddingVertical: 12,
    },
    activeReset: {
      backgroundColor: Colors.light.tint,
    },
    resetText: {
      fontWeight: "600",
      color: Colors.light.tint,
    },
    activeResetText: {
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
  });
