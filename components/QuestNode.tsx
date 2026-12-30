import type { Palette } from "@/constants/Colors";
import { useTheme, useThemedStyles } from "@/components/useTheme";
import React from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { projectStorageImage } from "@/utils/imageSource";
import { describeQuest, type Quest, type QuestProgress } from "@/utils/questProgress";

const ProgressBar = ({ progress, color }: { progress: number; color: string }) => {
  const { colors } = useTheme();
  return (
    <View
      style={{
        height: 10,
        width: "100%",
        backgroundColor: colors.track,
        borderRadius: 5,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          height: "100%",
          width: `${Math.min(Math.max(progress * 100, 0), 100)}%`,
          backgroundColor: color,
        }}
      />
    </View>
  );
};

const PauseButton = ({ isPaused, onPress }: { isPaused: boolean; onPress: () => void }) => {
  const styles = useThemedStyles(makeStyles);
  return (
    <TouchableOpacity
      style={[styles.pauseButton, isPaused && styles.pausedActive]}
      onPress={onPress}
    >
      <Text style={{ color: "white" }}>{isPaused ? "Resume Quest" : "Pause Quest"}</Text>
    </TouchableOpacity>
  );
};

const CompletedBadge = () => {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.completedBadge}>
      <Text style={{ color: "white", fontWeight: "bold" }}>Quest Complete!</Text>
    </View>
  );
};

interface QuestNodeProps {
  quest: Quest;
  progress: QuestProgress | undefined;
  isLocked: boolean;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onTogglePause: () => void;
}

/** One part of a quest line: thumbnail, progress bar, and the story when open. */
export default function QuestNode({
  quest,
  progress,
  isLocked,
  isExpanded,
  onToggleExpand,
  onTogglePause,
}: QuestNodeProps) {
  const styles = useThemedStyles(makeStyles);
  const status = describeQuest(quest, progress);

  return (
    <View style={styles.node}>
      <TouchableOpacity
        disabled={isLocked}
        onPress={onToggleExpand}
        style={isLocked && styles.lockedContent}
      >
        <View style={styles.row}>
          <Image
            source={
              projectStorageImage(quest.quest_image) ??
              require("../assets/sprites/quests/quest-placeholder.png")
            }
            style={styles.thumb}
          />
          <View style={styles.textContainer}>
            <Text style={styles.nodeTitle}>{quest.title}</Text>
            <Text style={styles.subtext}>{isLocked ? "??? (Locked)" : status.text}</Text>
          </View>
        </View>
      </TouchableOpacity>

      {isLocked && (
        <View style={styles.lockOverlay} pointerEvents="none">
          <Text style={styles.lockIcon}>🔒</Text>
        </View>
      )}

      {!isLocked && (
        <View style={styles.progressSection}>
          <ProgressBar progress={status.ratio} color={status.barColor} />
        </View>
      )}

      {isExpanded && (
        <View style={styles.descriptionBox}>
          <Text style={styles.storyText}>
            {status.isCompleted ? quest.completion_text : quest.intro_text}
          </Text>
          {status.isCompleted ? (
            <CompletedBadge />
          ) : (
            <PauseButton isPaused={!!progress?.is_paused} onPress={onTogglePause} />
          )}
        </View>
      )}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    node: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 15,
      marginBottom: 15,
      elevation: 2,
    },
    lockedContent: { opacity: 0.22 },
    row: { flexDirection: "row", alignItems: "center" },
    thumb: { width: 50, height: 50, borderRadius: 8, marginRight: 15 },
    textContainer: { flex: 1 },
    nodeTitle: { fontSize: 18, fontWeight: "bold", color: colors.text },
    subtext: { color: colors.textMuted },
    progressSection: { marginTop: 15 },
    descriptionBox: {
      marginTop: 15,
      padding: 10,
      backgroundColor: colors.paper,
      borderRadius: 8,
    },
    storyText: { fontSize: 14, color: colors.ink, lineHeight: 20 },
    pauseButton: {
      marginTop: 10,
      backgroundColor: "#E67E22",
      padding: 8,
      borderRadius: 5,
      alignItems: "center",
    },
    pausedActive: { backgroundColor: "#2ECC71" },
    completedBadge: {
      marginTop: 10,
      backgroundColor: "#3498DB",
      padding: 8,
      borderRadius: 5,
      alignItems: "center",
    },
    lockOverlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: "rgba(0,0,0,0.05)",
      justifyContent: "center",
      alignItems: "center",
      zIndex: 1,
      borderRadius: 12,
    },
    lockIcon: {
      fontSize: 24,
      opacity: 0.35,
    },
  });
