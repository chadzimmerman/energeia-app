import CharacterStats from "@/components/CharacterStats";
import HabitList from "@/components/HabitList";
import { Screen } from "@/components/Themed";
import { Theme, useTheme } from "@/components/useTheme";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text } from "react-native";
import { supabase } from "../../utils/supabase";
import { useSeason } from "@/contexts/SeasonContext";
import { energeiaForLevel } from "@/utils/leveling";
import { takeBossAttack } from "@/utils/questEvents";
import { scoreHabit } from "@/utils/scoreHabit";
import { anniversaryAchievements, type Direction } from "@/utils/scoring";
import { grantAchievement } from "../../utils/grantAchievement";
import { resolveCharacterImage } from "../../utils/resolveCharacterImage";
import HabitEditModal from "../HabitEditModal";
import DeathModal from "../DeathModal";
import { useProfile } from "@/contexts/ProfileContext";
import { hasTutorialBeenSeen } from "@/components/TutorialOverlay";
import { useTutorial } from "@/contexts/TutorialContext";

const TUTORIAL_MOCK_HABITS = [
  {
    id: "mock-1",
    title: "No Smoking",
    is_positive: false,
    is_negative: true,
    streak_level: -2,
    difficulty: 6,
    reset_frequency: "daily",
  },
  {
    id: "mock-2",
    title: "Donate food to women's shelter",
    is_positive: true,
    is_negative: true,
    streak_level: 0,
    difficulty: 5,
    reset_frequency: "weekly",
  },
  {
    id: "mock-3",
    title: "Volunteer at the homeless shelter",
    is_positive: true,
    is_negative: false,
    streak_level: 4,
    difficulty: 7,
    reset_frequency: "weekly",
  },
  {
    id: "mock-4",
    title: "Attend Divine Liturgy",
    is_positive: true,
    is_negative: false,
    streak_level: 2,
    difficulty: 5,
    reset_frequency: "weekly",
  },
  {
    id: "mock-5",
    title: "Read for 20 minutes",
    is_positive: true,
    is_negative: false,
    streak_level: 1,
    difficulty: 3,
    reset_frequency: "daily",
  },
];

// The tutorial's sample habits look real but do nothing when pressed.
const MOCK_LIST_PROPS = {
  habits: TUTORIAL_MOCK_HABITS,
  onScore: () => {},
  onEdit: () => {},
  onReorder: () => {},
};

interface Habit {
  id: string;
  title: string;
  is_positive: boolean;
  is_negative: boolean;
  difficulty: number;
  streak_level: number;
  reset_frequency: string;
}

// Spinner colour per scheme. Light keeps the original blue.
const SPINNER_COLOR = { light: "#0000ff", dark: "#A9B0CC" };

export default function HabitScreen() {
  const { seasonBackground } = useSeason();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const router = useRouter();
  const {
    profile,
    equippedCharacterSet,
    equippedOverlays,
    animalCompanion,
    petName,
    petTappedToday,
    handlePetTap,
    wallItems,
    floorItems,
    handItems,
    characterBgColors,
    refreshProfile,
  } = useProfile();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [isEditModalVisible, setIsEditModalVisible] = useState(false);
  const [habitToEdit, setHabitToEdit] = useState<Habit | null>(null);
  const [isDeathModalVisible, setIsDeathModalVisible] = useState(false);
  const [deathLostItemName, setDeathLostItemName] = useState<string | null>(null);
  const { isVisible: isTutorialVisible, start: startTutorial } = useTutorial();

  const fetchHabits = useCallback(async (currentUserId: string) => {
    try {
      const { data, error } = await supabase
        .from("user_habits")
        .select("*")
        .eq("user_id", currentUserId)
        .order("order_index", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: false });

      if (error) throw error;

      setHabits(data as Habit[]);
    } catch (e: any) {
      console.error("Habit Fetch Error:", e.message);
      setError(`Habit Fetch Error: ${e.message}`);
    }
  }, []);

  const handleReorder = useCallback(async (reorderedHabits: Habit[]) => {
    setHabits(reorderedHabits); // optimistic update — UI moves instantly
    for (let i = 0; i < reorderedHabits.length; i++) {
      await supabase.from("user_habits").update({ order_index: i }).eq("id", reorderedHabits[i].id);
    }
  }, []);

  // --- Authentication (Run only once on mount) ---
  useEffect(() => {
    const authenticate = async () => {
      setLoading(true);
      setError(null);
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const user = session?.user;
        if (user) {
          setUserId(user.id);
        } else {
          setError("Not logged in.");
        }
      } catch (e: any) {
        console.error("Authentication Error:", e.message);
        setError(`Authentication Error: ${e.message}`);
      } finally {
        setLoading(false);
      }
    };
    authenticate();
  }, []);

  // --- Onboarding redirect — runs when context profile loads ---
  useEffect(() => {
    if (profile && !profile.player_class) {
      router.replace("/onboarding");
    }
  }, [profile, router]);

  // --- Show tutorial on first ever visit (after profile is ready) ---
  // The profile object changes whenever another tab refreshes it (the Calendar
  // tab does, mid-tour), so check once per user. Otherwise the tour restarts at
  // step 1 every time it switches tabs, because it is only marked seen at the end.
  const tutorialCheckedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!userId || !profile || !profile.player_class) return;
    if (tutorialCheckedFor.current === userId) return;
    tutorialCheckedFor.current = userId;
    hasTutorialBeenSeen(userId).then((seen) => {
      if (!seen) startTutorial({ userId, playerClass: profile.player_class ?? "" });
    });
  }, [userId, profile, startTutorial]);

  // --- Habit + context refresh on focus ---
  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      const runFetch = async () => {
        if (userId && isActive) {
          await takeBossAttack(userId);
          await fetchHabits(userId);
          await refreshProfile();

          // Anniversary achievements — checked lazily on each focus
          const {
            data: { session },
          } = await supabase.auth.getSession();
          const createdAt = session?.user?.created_at;
          if (createdAt) {
            for (const achievement of anniversaryAchievements(createdAt, new Date())) {
              grantAchievement(userId, achievement);
            }
          }
        }
      };

      runFetch();

      return () => {
        isActive = false;
      };
    }, [userId, fetchHabits, refreshProfile]),
  );

  const handleScoreHabit = async (habitId: string, direction: Direction) => {
    if (!userId) {
      console.error("Cannot score habit: User ID not available.");
      return;
    }

    try {
      const result = await scoreHabit(userId, habitId, direction);
      if (result.died) {
        setDeathLostItemName(result.lostItemName);
        setIsDeathModalVisible(true);
      }
      await fetchHabits(userId);
      await refreshProfile();
    } catch (e: any) {
      console.error("Score & Stat Update Error:", e.message);
    }
  };

  //Habit editing and deletion
  const handleEditHabit = useCallback((habit: Habit) => {
    setHabitToEdit(habit);
    setIsEditModalVisible(true);
  }, []);

  const handleCloseEditModal = useCallback(() => {
    setIsEditModalVisible(false);
    setHabitToEdit(null);
  }, []);

  // When the modal closes after a save/delete, we need to refresh the habit list
  const handleHabitChange = async () => {
    if (userId) {
      await fetchHabits(userId);
    }
  };

  const showMockHabits = isTutorialVisible && habits.length === 0;

  // --- Render Logic ---

  if (loading) {
    return (
      <Screen style={styles.container}>
        <ActivityIndicator
          size="large"
          color={SPINNER_COLOR[theme.scheme]}
          style={styles.loading}
        />
        <Text style={styles.text}>Connecting to the Monastery...</Text>
      </Screen>
    );
  }

  if (error) {
    return (
      <Screen style={styles.container}>
        <Text style={styles.errorText}>Database Error: {error}</Text>
        <Text style={styles.subtitle}>
          Please check your Supabase credentials, network connection, and RLS policies.
        </Text>
      </Screen>
    );
  }

  if (!profile) {
    return (
      <Screen style={styles.container}>
        <ActivityIndicator
          size="large"
          color={SPINNER_COLOR[theme.scheme]}
          style={styles.loading}
        />
      </Screen>
    );
  }

  return (
    <Screen style={styles.container}>
      <CharacterStats
        backgroundImageSource={seasonBackground}
        characterImageSource={resolveCharacterImage(profile.character_image_path, profile.level)}
        equippedCharacterSet={equippedCharacterSet}
        currentHealth={profile.current_health}
        maxHealth={profile.max_health}
        currentEnergy={profile.current_energeia}
        maxEnergy={energeiaForLevel(profile.level)}
        equippedOverlays={equippedOverlays}
        level={profile.level}
        animalCompanion={animalCompanion}
        petName={petName}
        petTappedToday={petTappedToday}
        onPetTap={handlePetTap}
        wallItems={wallItems}
        floorItems={floorItems}
        handItems={handItems}
        characterBgColors={characterBgColors}
      />
      <HabitList
        {...(showMockHabits
          ? MOCK_LIST_PROPS
          : {
              habits,
              onScore: handleScoreHabit,
              onEdit: handleEditHabit,
              onReorder: handleReorder,
            })}
      />
      <HabitEditModal
        isVisible={isEditModalVisible}
        onClose={handleCloseEditModal}
        habitToEdit={habitToEdit}
        onHabitChange={handleHabitChange}
      />
      <DeathModal
        visible={isDeathModalVisible}
        gender={profile.character_image_path?.includes("_female") ? "female" : "male"}
        lostItemName={deathLostItemName}
        onRise={() => setIsDeathModalVisible(false)}
      />
    </Screen>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      alignItems: "center",
    },
    title: {
      fontSize: 20,
      fontWeight: "bold",
    },
    loading: {
      marginTop: 40,
    },
    errorText: {
      color: "red",
      fontWeight: "bold",
      marginTop: 20,
    },
    subtitle: {
      fontSize: 14,
      color: theme.colors.textMuted,
      textAlign: "center",
      paddingHorizontal: 20,
    },
    text: {
      marginTop: 10,
      fontSize: 16,
      color: theme.colors.text,
    },
  });
