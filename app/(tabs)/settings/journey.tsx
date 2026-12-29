import type { Palette } from "@/constants/Colors";
import { useThemedStyles } from "@/components/useTheme";
import { supabase } from "@/utils/supabase";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Text as ThemedText } from "@/components/Themed";
import QuestNode from "@/components/QuestNode";
import { isQuestLocked, type ProgressByQuest, type Quest } from "@/utils/questProgress";
import { progressWithFirstQuestStarted } from "@/utils/questStart";
import { classQuestKey } from "@/utils/classQuestKey";

const CLASS_LABELS: Record<string, string> = {
  monk: "Monk",
  fighter: "Fighter",
  princess: "Princess",
  noble: "Noble",
};

const CLASS_DESCRIPTIONS: Record<string, string> = {
  monk: "The path of theosis — through silence, fasting, and noetic warfare.",
  fighter: "The way of the warrior — discipline, courage, and righteous battle.",
  princess: "The crown of humility — service, generosity, and ancient wisdom.",
  noble: "The burden of the throne — just rule, stewardship, and righteous sovereignty.",
};

/** This class's quest line and the player's progress through it. */
async function loadClassQuests(userId: string, playerClass: string) {
  const { data: questData } = await supabase
    .from("seasonal_stories")
    .select("*")
    .eq("quest_line_type", "class")
    .eq("class_key", playerClass)
    .eq("is_active", true)
    .order("part_number", { ascending: true });
  const quests: Quest[] = questData ?? [];

  const questIds = quests.map((q) => q.id);
  const { data: progressData } = await supabase
    .from("user_story_progress")
    .select("*")
    .eq("user_id", userId)
    .in("story_id", questIds.length > 0 ? questIds : [-1]);

  const progress = await progressWithFirstQuestStarted(userId, quests, progressData);
  return { quests, progress };
}

export default function JourneyScreen() {
  const styles = useThemedStyles(makeStyles);
  const [quests, setQuests] = useState<Quest[]>([]);
  const [userProgress, setUserProgress] = useState<ProgressByQuest>({});
  const [userClass, setUserClass] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const loadJourneyData = useCallback(async () => {
    setLoading(true);
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) return;

    // Get user's class
    const { data: profile } = await supabase
      .from("profiles")
      .select("player_class")
      .eq("id", session.user.id)
      .single();

    const playerClass = profile?.player_class ?? null;
    setUserClass(playerClass);

    if (!playerClass) {
      setLoading(false);
      return;
    }

    const { quests, progress } = await loadClassQuests(
      session.user.id,
      classQuestKey(playerClass) ?? "",
    );
    setQuests(quests);
    setUserProgress(progress);
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadJourneyData();
    }, [loadJourneyData]),
  );

  const handleTogglePause = async (questId: number) => {
    const current = userProgress[questId];
    if (!current) return;
    const newPause = !current.is_paused;
    const { error } = await supabase
      .from("user_story_progress")
      .update({ is_paused: newPause })
      .eq("id", current.id);
    if (!error) {
      setUserProgress((prev) => ({ ...prev, [questId]: { ...current, is_paused: newPause } }));
    }
  };

  if (loading)
    return (
      <View style={styles.container}>
        <ThemedText>Loading your journey...</ThemedText>
      </View>
    );

  if (!userClass)
    return (
      <View style={styles.container}>
        <Text style={styles.emptyText}>
          You haven't chosen a class yet. Visit the character screen to begin your journey.
        </Text>
      </View>
    );

  const classKey = classQuestKey(userClass) ?? "";

  return (
    <ScrollView style={styles.container}>
      {/* Class header */}
      <View style={styles.classHeader}>
        <Text style={styles.classTitle}>{CLASS_LABELS[classKey] ?? userClass} Quest Line</Text>
        <Text style={styles.classDescription}>{CLASS_DESCRIPTIONS[classKey] ?? ""}</Text>
      </View>

      {quests.map((quest, index) => (
        <QuestNode
          key={quest.id}
          quest={quest}
          progress={userProgress[quest.id]}
          isLocked={isQuestLocked(quests, index, userProgress)}
          isExpanded={expandedId === quest.id}
          onToggleExpand={() => setExpandedId(expandedId === quest.id ? null : quest.id)}
          onTogglePause={() => handleTogglePause(quest.id)}
        />
      ))}

      {quests.length === 0 && (
        <Text style={styles.emptyText}>No class quests found. Please contact support.</Text>
      )}
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, padding: 15, backgroundColor: colors.paper },
    classHeader: {
      backgroundColor: "#4A3728",
      borderRadius: 12,
      padding: 18,
      marginBottom: 20,
    },
    classTitle: {
      fontSize: 20,
      fontWeight: "bold",
      color: "#F5DEB3",
      marginBottom: 6,
    },
    classDescription: {
      fontSize: 13,
      color: "#C8A97E",
      lineHeight: 18,
      fontStyle: "italic",
    },
    emptyText: {
      textAlign: "center",
      color: colors.textSubtle,
      marginTop: 40,
      fontSize: 14,
      lineHeight: 20,
    },
  });
