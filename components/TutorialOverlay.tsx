import { useTheme } from "@/components/useTheme";
import TutorialCard from "@/components/TutorialCard";
import TutorialSpotlight from "@/components/TutorialSpotlight";
import { TUTORIAL_TARGET, type TutorialTargetId } from "@/constants/tutorialTargets";
import { useTutorial } from "@/contexts/TutorialContext";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  Modal,
  StyleSheet,
  Text,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { padRect, placeCard, type Rect, type Size } from "@/utils/tutorialLayout";

// ─── Persistence helpers ──────────────────────────────────────────────────────

const tutorialKey = (userId: string) => `energeia_tutorial_v1_seen_${userId}`;

export async function hasTutorialBeenSeen(userId: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(tutorialKey(userId))) === "true";
  } catch {
    return false;
  }
}

export async function markTutorialSeen(userId: string): Promise<void> {
  try {
    await AsyncStorage.setItem(tutorialKey(userId), "true");
  } catch {}
}

export async function resetTutorial(userId: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(tutorialKey(userId));
  } catch {}
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface TutorialStep {
  title: React.ReactNode;
  body: React.ReactNode;
  // The element to highlight, or null for a full dim with the card centred.
  target: TutorialTargetId | null;
  // Extra corner marks drawn on other elements inside the highlight.
  marks?: TutorialTargetId[];
  // If defined, navigate to this tab when this step becomes active
  tabRoute: string | null;
}

// ─── Steps ───────────────────────────────────────────────────────────────────
//
// Each step names the element it points at (see constants/tutorialTargets.ts).
// The highlight is measured from the real screen, so no coordinates live here.

const STEPS: TutorialStep[] = [
  {
    title: "...!",
    body: (
      <>
        {"Hey — hey, you! "}
        <Text style={{ fontStyle: "italic" }}>Bwak!</Text>
        {"\n\nYou... "}
        <Text style={{ fontStyle: "italic" }}>Cluck! Cluck!</Text>
        {"...\n\n...You can actually understand me?!"}
      </>
    ),
    target: null,
    tabRoute: "/(tabs)",
  },
  {
    title: "Oh my goodness!",
    body: (
      <>
        {"I have not seen you around here before! "}
        <Text style={{ fontStyle: "italic" }}>Bwak bwak!</Text>
        {" You must already be on the path of "}
        <Text style={{ fontStyle: "italic" }}>theosis</Text>
        {" if you found your way all the way here!\n\nWait... what? "}
        <Text style={{ fontStyle: "italic" }}>B-kawk?!</Text>
        {
          " What is theosis? You don't know?!\n\nTheosis is participation in the energies of this land — the "
        }
        <Text style={{ fontStyle: "italic" }}>Energeia</Text>
        {". "}
        <Text style={{ fontStyle: "italic" }}>Cluck cluck…</Text>
      </>
    ),
    target: null,
    tabRoute: "/(tabs)",
  },
  {
    title: (
      <>
        {"Welcome to the World of "}
        <Text style={{ fontStyle: "italic" }}>Energe.ia</Text>
      </>
    ),
    body: (
      <>
        {"Well then — "}
        <Text style={{ fontStyle: "italic" }}>cluck</Text>
        {
          " — this is your little retreat from the world. A place to tend your daily habits, grow in virtue, and walk the ancient paths.\n\n"
        }
        <Text style={{ fontStyle: "italic" }}>Cluck cluck…</Text>{" "}
        <Text style={{ fontStyle: "italic" }}>
          The fathers of our traditions walk with you here.
        </Text>
      </>
    ),
    target: null,
    tabRoute: "/(tabs)",
  },
  {
    title: "That's You",
    body: (
      <>
        {"That little soul up there is yours. "}
        <Text style={{ fontStyle: "italic" }}>Bwak!</Text>
        {" Every good thing you do out in the real world shows up right here.\n\nGo on — grow!"}
      </>
    ),
    target: TUTORIAL_TARGET.character,
    tabRoute: "/(tabs)",
  },
  {
    title: "Body & Spirit",
    body: (
      <>
        {"❤️ "}
        <Text style={{ fontStyle: "italic" }}>Health</Text>
        {
          " keeps you standing. Let it reach zero and you'll face a hard reset: your level progress will reset to 1, and a random item will disappear. "
        }
        <Text style={{ fontStyle: "italic" }}>B-kawk!</Text>
        {"\n\n⚡ "}
        <Text style={{ fontStyle: "italic" }}>Energeia</Text>
        {" is what you earn doing good works and avoiding the bad ones. "}
        <Text style={{ fontStyle: "italic" }}>Bwak bwak!</Text>
        {" Fill it up. As you grow in good deeds, so does your level!"}
      </>
    ),
    target: TUTORIAL_TARGET.statBars,
    tabRoute: "/(tabs)",
  },
  {
    title: "Your Daily Work",
    body: (
      <>
        {"These are the habits you've sworn to — daily, weekly, or on your own schedule. "}
        <Text style={{ fontStyle: "italic" }}>Cluck.</Text>
        {"\n\nTap a habit's name to change it. Hold the grip on the left to move it around. "}
        <Text style={{ fontStyle: "italic" }}>Bwak!</Text>
      </>
    ),
    target: TUTORIAL_TARGET.habitRow,
    tabRoute: "/(tabs)",
  },
  {
    title: "The Two Ways",
    body: (
      <>
        {"⊕ marks a good day — earn "}
        <Text style={{ fontStyle: "italic" }}>Energeia</Text>
        {" and watch your streak grow. "}
        <Text style={{ fontStyle: "italic" }}>Bwak bwak!</Text>
        {"\n\n⊖ marks a stumble — lose some health and reset the streak. "}
        <Text style={{ fontStyle: "italic" }}>Cluck cluck…</Text>
        {
          "\n\nIt's alright. One father once told me 'Struggle until your last breath!' He was very wise."
        }
      </>
    ),
    target: TUTORIAL_TARGET.habitRow,
    marks: [TUTORIAL_TARGET.habitMinus, TUTORIAL_TARGET.habitPlus],
    tabRoute: "/(tabs)",
  },
  {
    title: "Your Record",
    body: (
      <>
        {"Every choice gets written down in color. "}
        <Text style={{ fontStyle: "italic" }}>Cluck.</Text>
        {
          " Green for the good days, red for the hard ones.\n\nTap any day on the calendar to see what happened. "
        }
        <Text style={{ fontStyle: "italic" }}>Bwak!</Text>
        {" Honest records make for honest growth."}
      </>
    ),
    target: TUTORIAL_TARGET.tabCalendar,
    tabRoute: "/(tabs)/calendar-tab",
  },
  {
    title: "The Market",
    body: (
      <>
        {"Spend your "}
        <Text style={{ fontStyle: "italic" }}>Energeia</Text>
        {" on sacred items over in the market. "}
        <Text style={{ fontStyle: "italic" }}>B-kawk!</Text>
        {
          " Equip what you earn.\n\nSome items do more than just look nice, if you know what I mean. "
        }
        <Text style={{ fontStyle: "italic" }}>Cluck cluck…</Text>
      </>
    ),
    target: TUTORIAL_TARGET.tabItems,
    tabRoute: "/(tabs)/items-tab",
  },
  {
    title: "Home Base",
    body: (
      <>
        {"Settings holds your profile, achievements, and seasonal stories. "}
        <Text style={{ fontStyle: "italic" }}>Cluck!</Text>
        {"\n\nThere's a stable there too. "}
        <Text style={{ fontStyle: "italic" }}>Bwak…</Text>
        {" That one's my particular favorite — come on over when you're ready."}
      </>
    ),
    target: TUTORIAL_TARGET.tabSettings,
    tabRoute: "/(tabs)/settings",
  },
  {
    title: "Right There",
    body: (
      <>
        {"That's you at the top — your class, your guild, your stories. "}
        <Text style={{ fontStyle: "italic" }}>Cluck cluck!</Text>
        {" Everything you're building.\n\nCome back here when you want to see how far you've come."}
      </>
    ),
    target: TUTORIAL_TARGET.userHeader,
    tabRoute: "/(tabs)/settings",
  },
  {
    title: "Off You Go",
    body: null, // rendered dynamically based on playerClass — see buildLastStepBody
    target: null,
    tabRoute: null,
  },
];

// ─── Component ────────────────────────────────────────────────────────────────

const HOLE_PAD = 8;
const MARK_PAD = 3;
const CARD_MAX_WIDTH = 380;
const CARD_MARGIN = 20;

const buildLastStepBody = (_playerClass?: string): React.ReactNode => (
  <>
    {"This hermitage awaits your practice and prayers.\n\n"}
    <Text style={{ fontStyle: "italic" }}>Bwak!</Text>
    {
      " Every good work matters. Tend to your habits — they're the heartbeat of this little retreat from the world. "
    }
    <Text style={{ fontStyle: "italic" }}>Cluck cluck…</Text>
    {"\n\nYour journey has only just begun."}
  </>
);

/**
 * The guided tour. Mounted once, in the tabs layout, so it can cover the tab bar
 * and point at the tab icons. Visibility and the user come from TutorialContext.
 */
export default function TutorialOverlay() {
  const { isVisible, stepIndex, userId, playerClass, rects, setStepIndex, stop } = useTutorial();
  const { accent } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const screen: Size = { width, height };

  const [cardSize, setCardSize] = useState<Size>({ width: 0, height: 0 });

  // Track last navigated route so we only fire navigation on actual tab changes
  const prevRouteRef = useRef<string | null>(null);

  const overlayOpacity = useRef(new Animated.Value(0)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;
  const cardTranslate = useRef(new Animated.Value(10)).current;

  const step = STEPS[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === STEPS.length - 1;

  // Fade in when opened
  useEffect(() => {
    if (isVisible) {
      prevRouteRef.current = null;
      Animated.timing(overlayOpacity, {
        toValue: 1,
        duration: 350,
        useNativeDriver: true,
      }).start();
    } else {
      overlayOpacity.setValue(0);
    }
  }, [isVisible, overlayOpacity]);

  // Navigate to the step's background tab when the tab changes
  useEffect(() => {
    if (!isVisible) return;
    const targetRoute = STEPS[stepIndex].tabRoute;
    if (targetRoute && targetRoute !== prevRouteRef.current) {
      router.navigate(targetRoute as any);
      prevRouteRef.current = targetRoute;
    }
  }, [stepIndex, isVisible, router]);

  // Slide+fade the card in on each step change
  useEffect(() => {
    if (!isVisible) return;
    cardOpacity.setValue(0);
    cardTranslate.setValue(10);
    Animated.parallel([
      Animated.timing(cardOpacity, {
        toValue: 1,
        duration: 260,
        useNativeDriver: true,
      }),
      Animated.timing(cardTranslate, {
        toValue: 0,
        duration: 260,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();
  }, [stepIndex, isVisible, cardOpacity, cardTranslate]);

  const hole: Rect | null = (step.target && rects[step.target]) || null;
  const padded = hole ? padRect(hole, HOLE_PAD, screen) : null;
  const marks = (step.marks ?? []).flatMap((id) => {
    const rect = rects[id];
    return rect ? [padRect(rect, MARK_PAD, screen)] : [];
  });

  const cardWidth = Math.min(width - CARD_MARGIN * 2, CARD_MAX_WIDTH);
  const cardPosition = placeCard(
    padded,
    { width: cardWidth, height: cardSize.height },
    screen,
    insets,
  );

  const finish = () => {
    markTutorialSeen(userId);
    router.navigate("/(tabs)" as any);
    stop();
  };

  const goNext = () => {
    if (isLast) {
      finish();
    } else {
      setStepIndex(stepIndex + 1);
    }
  };

  const goBack = () => {
    if (!isFirst) setStepIndex(stepIndex - 1);
  };

  if (!isVisible) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={finish}>
      <Animated.View style={[styles.root, { opacity: overlayOpacity }]}>
        <TutorialSpotlight hole={padded} marks={marks} screen={screen} accent={accent} />

        <Animated.View
          style={[
            styles.cardWrap,
            {
              left: cardPosition.x,
              top: cardPosition.y,
              opacity: cardOpacity,
              transform: [{ translateY: cardTranslate }],
            },
          ]}
        >
          <TutorialCard
            title={step.title}
            body={isLast ? buildLastStepBody(playerClass) : step.body}
            stepIndex={stepIndex}
            total={STEPS.length}
            isFirst={isFirst}
            isLast={isLast}
            accent={accent}
            width={cardWidth}
            onNext={goNext}
            onBack={goBack}
            onSkip={finish}
            onLayout={(event: LayoutChangeEvent) =>
              setCardSize({
                width: event.nativeEvent.layout.width,
                height: event.nativeEvent.layout.height,
              })
            }
          />
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  cardWrap: {
    position: "absolute",
  },
});

// Exported so tests can check the step list without copying it.
export const TUTORIAL_STEP_COUNT = STEPS.length;
