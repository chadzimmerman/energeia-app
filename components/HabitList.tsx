import React, { useMemo } from "react";
import { StyleSheet } from "react-native";
import { Text, View } from "@/components/Themed";
import { Theme, useTheme } from "@/components/useTheme";
import DraggableFlatList, {
  RenderItemParams,
  ScaleDecorator,
} from "react-native-draggable-flatlist";
import HabitItem from "./HabitItem";
import TutorialTarget from "@/components/TutorialTarget";
import { TUTORIAL_TARGET } from "@/constants/tutorialTargets";

interface Habit {
  id: string;
  title: string;
  is_positive: boolean;
  is_negative: boolean;
  streak_level: number;
  difficulty: number;
  reset_frequency: string;
}

interface HabitListProps {
  habits: Habit[];
  onScore: (habitId: string, direction: "up" | "down") => void;
  onEdit: (habit: Habit) => void;
  onReorder: (habits: Habit[]) => void;
}

const HabitList: React.FC<HabitListProps> = ({ habits, onScore, onEdit, onReorder }) => {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  if (!habits || habits.length === 0) {
    return (
      <View style={styles.noHabitsContainer}>
        <Text style={styles.noHabitsText}>You haven't added any habits yet!</Text>
        <Text style={styles.noHabitsSubtext}>
          Tap the '+' icon above to define your first task.
        </Text>
      </View>
    );
  }

  const renderItem = ({ item, drag, isActive, getIndex }: RenderItemParams<Habit>) => {
    // Only the first row is a tutorial target, so the highlight has one meaning.
    const isFirst = getIndex() === 0;
    return (
      <ScaleDecorator>
        <TutorialTarget id={isFirst ? TUTORIAL_TARGET.habitRow : undefined}>
          <HabitItem
            habit={item}
            onScore={onScore}
            onEdit={onEdit}
            drag={drag}
            isActive={isActive}
            isFirst={isFirst}
          />
        </TutorialTarget>
      </ScaleDecorator>
    );
  };

  return (
    <DraggableFlatList
      data={habits}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      onDragEnd={({ data }) => onReorder(data)}
      contentContainerStyle={styles.listContainer}
    />
  );
};

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    listContainer: {
      paddingVertical: 10,
      paddingHorizontal: 15,
    },
    noHabitsContainer: {
      padding: 30,
      alignItems: "center",
      justifyContent: "center",
    },
    noHabitsText: {
      fontSize: 18,
      fontWeight: "bold",
      color: theme.colors.textMuted,
      textAlign: "center",
      marginBottom: 8,
    },
    noHabitsSubtext: {
      fontSize: 14,
      color: theme.colors.textSubtle,
      textAlign: "center",
    },
  });

export default HabitList;
