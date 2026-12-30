import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { cornerBars, Rect, scrimRects, Size } from "@/utils/tutorialLayout";

const SCRIM = "rgba(6, 2, 20, 0.72)";
const DARK = "#060214";
const MARK = "#FFD54A";

interface TutorialSpotlightProps {
  /** The padded hole to highlight, or null for a full-screen scrim with no highlight. */
  hole: Rect | null;
  /** Small corner marks drawn on top of the hole (for example on the score buttons). */
  marks: Rect[];
  screen: Size;
  accent: string;
}

const absolute = (rect: Rect) => ({
  position: "absolute" as const,
  left: rect.x,
  top: rect.y,
  width: rect.width,
  height: rect.height,
});

/** Dims the screen with four rectangles and frames the hole in a square pixel border. */
export default function TutorialSpotlight({ hole, marks, screen, accent }: TutorialSpotlightProps) {
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!hole) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.6,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [hole, pulse]);

  const scrim = hole
    ? scrimRects(hole, screen)
    : [{ x: 0, y: 0, width: screen.width, height: screen.height }];

  return (
    <>
      {scrim.map((rect, index) => (
        <View
          key={`scrim-${index}`}
          pointerEvents="none"
          style={[{ position: "absolute", backgroundColor: SCRIM }, absolute(rect)]}
        />
      ))}

      {hole && (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: pulse }]}>
          {/* Outer dark line, then the bright accent border, then an inner dark line. */}
          <View
            style={[
              styles.line,
              { borderColor: DARK },
              absolute({
                x: hole.x - 4,
                y: hole.y - 4,
                width: hole.width + 8,
                height: hole.height + 8,
              }),
            ]}
          />
          <View style={[styles.accentLine, { borderColor: accent }, absolute(hole)]} />
          <View
            style={[
              styles.line,
              { borderColor: DARK },
              absolute({
                x: hole.x + 3,
                y: hole.y + 3,
                width: hole.width - 6,
                height: hole.height - 6,
              }),
            ]}
          />
          {/* Notches: a small accent square on each corner. */}
          {[
            { x: hole.x - 6, y: hole.y - 6 },
            { x: hole.x + hole.width, y: hole.y - 6 },
            { x: hole.x - 6, y: hole.y + hole.height },
            { x: hole.x + hole.width, y: hole.y + hole.height },
          ].map((corner, index) => (
            <View
              key={`notch-${index}`}
              style={[
                styles.notch,
                { backgroundColor: accent },
                absolute({ ...corner, width: 6, height: 6 }),
              ]}
            />
          ))}
        </Animated.View>
      )}

      {marks.flatMap((mark, markIndex) =>
        cornerBars(mark, 8, 2).map((bar, index) => (
          <View
            key={`mark-${markIndex}-${index}`}
            pointerEvents="none"
            style={[{ position: "absolute", backgroundColor: MARK }, absolute(bar)]}
          />
        )),
      )}
    </>
  );
}

const styles = StyleSheet.create({
  line: {
    position: "absolute",
    borderWidth: 2,
  },
  accentLine: {
    position: "absolute",
    borderWidth: 3,
  },
  notch: {
    position: "absolute",
  },
});
