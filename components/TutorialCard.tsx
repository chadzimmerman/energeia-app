import React from "react";
import {
  Image,
  LayoutChangeEvent,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
  ViewStyle,
} from "react-native";
import { useTheme } from "@/components/useTheme";

export const PIXEL_FONT = "PressStart2P_400Regular";
const DARK = "#060214";

interface TutorialCardProps {
  title: React.ReactNode;
  body: React.ReactNode;
  stepIndex: number;
  total: number;
  isFirst: boolean;
  isLast: boolean;
  accent: string;
  width: number;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
  style?: ViewStyle;
}

/** The narrator's text panel: a double pixel border, a title, progress squares and the buttons. */
export default function TutorialCard({
  title,
  body,
  stepIndex,
  total,
  isFirst,
  isLast,
  accent,
  width,
  onNext,
  onBack,
  onSkip,
  onLayout,
  style,
}: TutorialCardProps) {
  const { colors } = useTheme();
  const { height } = useWindowDimensions();

  return (
    <View
      testID="tutorial-card"
      onLayout={onLayout}
      style={[styles.outer, { width, borderColor: accent }, style]}
    >
      <View style={[styles.inner, { borderColor: accent, backgroundColor: colors.surface }]}>
        <View style={styles.header}>
          <Image
            source={require("../assets/sprites/animals/new_animals/hen.png")}
            style={styles.hen}
            resizeMode="contain"
          />
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        </View>

        <View testID="tutorial-progress" style={styles.progressRow}>
          {Array.from({ length: total }, (_, index) => (
            <View
              key={index}
              testID="tutorial-progress-segment"
              style={[
                styles.segment,
                { backgroundColor: index <= stepIndex ? accent : colors.divider },
              ]}
            />
          ))}
        </View>

        <ScrollView
          style={{ maxHeight: height * 0.3 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.bodyContent}
        >
          <Text style={[styles.body, { color: colors.ink }]}>{body}</Text>
        </ScrollView>

        <View style={styles.navRow}>
          <TouchableOpacity
            accessibilityLabel="Previous step"
            disabled={isFirst}
            onPress={onBack}
            style={[styles.secondary, { borderColor: colors.divider }, isFirst && { opacity: 0 }]}
          >
            <Text style={[styles.secondaryText, { color: colors.caption }]}>Back</Text>
          </TouchableOpacity>

          <TouchableOpacity accessibilityLabel="Skip tutorial" onPress={onSkip} style={styles.skip}>
            <Text style={[styles.skipText, { color: colors.hint }]}>Skip</Text>
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityLabel={isLast ? "Begin journey" : "Next step"}
            onPress={onNext}
            style={[styles.primary, { backgroundColor: accent }]}
          >
            <Text style={[styles.primaryText, { color: colors.onAccent }]}>
              {isLast ? "Begin" : "Next"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    borderWidth: 4,
    borderRadius: 0,
    padding: 3,
    shadowColor: DARK,
    shadowOffset: { width: 5, height: 5 },
    shadowOpacity: 0.6,
    shadowRadius: 0,
    elevation: 14,
  },
  inner: {
    borderWidth: 2,
    borderRadius: 0,
    padding: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
  },
  hen: {
    width: 56,
    height: 56,
  },
  title: {
    flex: 1,
    marginLeft: 12,
    fontFamily: PIXEL_FONT,
    fontSize: 11,
    lineHeight: 18,
  },
  progressRow: {
    flexDirection: "row",
    gap: 3,
    marginTop: 14,
    marginBottom: 10,
  },
  segment: {
    flex: 1,
    height: 6,
  },
  bodyContent: {
    paddingBottom: 8,
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
  },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
  },
  secondary: {
    borderWidth: 2,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  secondaryText: {
    fontFamily: PIXEL_FONT,
    fontSize: 9,
  },
  skip: {
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  skipText: {
    fontSize: 13,
    textDecorationLine: "underline",
  },
  primary: {
    borderWidth: 3,
    borderColor: DARK,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  primaryText: {
    fontFamily: PIXEL_FONT,
    fontSize: 10,
  },
});
