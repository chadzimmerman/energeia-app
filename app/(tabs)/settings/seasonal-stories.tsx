import type { Palette } from "@/constants/Colors";
import { useThemedStyles } from "@/components/useTheme";
import { supabase } from "@/utils/supabase";
import { grantAchievement } from "@/utils/grantAchievement";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Text as ThemedText } from "@/components/Themed";
import QuestNode from "@/components/QuestNode";
import { isQuestLocked, type ProgressByQuest, type Quest } from "@/utils/questProgress";
import { progressWithFirstQuestStarted } from "@/utils/questStart";

// determine season
const getCurrentSeasonString = () => {
  const month = new Date().getMonth(); // 0 = Jan, 11 = Dec

  if (month >= 11 || month <= 1) return "Winter (Dec–Feb)";
  if (month >= 2 && month <= 4) return "Spring (Mar–May)";
  if (month >= 5 && month <= 7) return "Summer (Jun–Aug)";
  return "Autumn (Sep–Nov)";
};

export default function StorylineScreen() {
  const styles = useThemedStyles(makeStyles);
  const [stories, setStories] = useState<Quest[]>([]);
  const [userProgress, setUserProgress] = useState<ProgressByQuest>({});
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const loadStoryData = useCallback(async () => {
    setLoading(true);
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) return;

    const currentSeason = getCurrentSeasonString();

    const { data: storyData, error: storyError } = await supabase
      .from("seasonal_stories")
      .select("*")
      .eq("season", currentSeason)
      .eq("is_active", true)
      .order("part_number", { ascending: true });

    if (storyError) console.error("Supabase Story Error:", storyError.message);

    const { data: progressData } = await supabase
      .from("user_story_progress")
      .select("*")
      .eq("user_id", session.user.id);

    const progressMap = await progressWithFirstQuestStarted(
      session.user.id,
      storyData,
      progressData,
    );

    setStories(storyData || []);
    setUserProgress(progressMap);
    setLoading(false);

    // Grant first_journey if any story has been completed
    if (progressData?.some((p) => p.is_completed === true)) {
      grantAchievement(session.user.id, "first_journey");
    }
  }, []);

  // Reload every time the screen comes into focus so damage/drops show immediately
  useFocusEffect(
    useCallback(() => {
      loadStoryData();
    }, [loadStoryData]),
  );

  const handleTogglePause = async (storyId: number) => {
    const currentProgress = userProgress[storyId];
    if (!currentProgress) return;

    const newPauseStatus = !currentProgress.is_paused;
    const { error } = await supabase
      .from("user_story_progress")
      .update({ is_paused: newPauseStatus })
      .eq("id", currentProgress.id);

    if (!error) {
      setUserProgress((prev) => ({
        ...prev,
        [storyId]: { ...currentProgress, is_paused: newPauseStatus },
      }));
    }
  };

  if (loading)
    return (
      <View style={styles.container}>
        <ThemedText>Reading the scrolls...</ThemedText>
      </View>
    );

  return (
    <ScrollView style={styles.container}>
      {stories.map((story, index) => (
        <QuestNode
          key={story.id}
          quest={story}
          progress={userProgress[story.id]}
          isLocked={isQuestLocked(stories, index, userProgress)}
          isExpanded={expandedId === story.id}
          onToggleExpand={() => setExpandedId(expandedId === story.id ? null : story.id)}
          onTogglePause={() => handleTogglePause(story.id)}
        />
      ))}
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, padding: 15, backgroundColor: colors.paper },
  });
