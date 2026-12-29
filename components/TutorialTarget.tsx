import React, { useCallback, useEffect, useRef } from "react";
import { StyleProp, useWindowDimensions, View, ViewStyle } from "react-native";
import type { TutorialTargetId } from "@/constants/tutorialTargets";
import { useTutorial } from "@/contexts/TutorialContext";

// Lists and scroll views can still be settling when the step changes, so measure
// again shortly after as well as right away.
const SETTLE_MS = 300;

interface TutorialTargetProps {
  /** Without an id the wrapper only lays out; nothing is registered. Used for repeated rows. */
  id?: TutorialTargetId;
  children?: React.ReactNode;
  /** Layout for the wrapper, for children that are absolutely positioned. */
  style?: StyleProp<ViewStyle>;
}

/**
 * Wraps an element so the tutorial can find it on screen. It reports the
 * element's window rect to TutorialContext on layout, on each step change, on
 * rotation, and once more after a short delay.
 */
export default function TutorialTarget({ id, children, style }: TutorialTargetProps) {
  const ref = useRef<View>(null);
  const { isVisible, stepIndex, registerRect } = useTutorial();
  const { width, height } = useWindowDimensions();

  const measure = useCallback(() => {
    if (!id) return;
    ref.current?.measureInWindow((x, y, measuredWidth, measuredHeight) => {
      if (measuredWidth > 0 && measuredHeight > 0) {
        registerRect(id, { x, y, width: measuredWidth, height: measuredHeight });
      }
    });
  }, [id, registerRect]);

  useEffect(() => {
    if (!id) return;
    measure();
    const timer = setTimeout(measure, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [id, measure, isVisible, stepIndex, width, height]);

  useEffect(
    () => () => {
      if (id) registerRect(id, null);
    },
    [id, registerRect],
  );

  return (
    <View ref={ref} collapsable={false} onLayout={measure} style={style}>
      {children}
    </View>
  );
}
