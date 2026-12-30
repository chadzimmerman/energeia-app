import type { Palette } from "@/constants/Colors";
import { useTheme, useThemedStyles } from "@/components/useTheme";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { useSeason } from "@/contexts/SeasonContext";
import {
  Dimensions,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

// Import for Icons

import CharacterStats from "@/components/CharacterStats";
import { Screen } from "@/components/Themed";
import Colors from "@/constants/Colors";
import { supabase } from "@/utils/supabase";
import { resolveCharacterImage } from "@/utils/resolveCharacterImage";
import { recomputeStreak } from "@/utils/recomputeStreak";
import { energeiaForLevel } from "@/utils/leveling";
import { useProfile, type Profile } from "@/contexts/ProfileContext";
import { hasTutorialBeenSeen } from "@/components/TutorialOverlay";
import { useFocusEffect } from "expo-router";
import DailyLogModal from "../calendar-modal";

type HabitLogs = Record<string, { status: HabitStatus; notes: string }>;

const buildTutorialMockLogs = (): HabitLogs => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const today = now.getDate();
  const entries: [number, HabitStatus][] = [
    [1, "green"],
    [2, "green"],
    [3, "orange"],
    [4, "green"],
    [5, "red"],
    [6, "green"],
    [7, "green"],
    [8, "green"],
    [9, "red"],
    [10, "green"],
    [11, "orange"],
    [12, "green"],
    [13, "green"],
    [14, "green"],
    [15, "red"],
    [16, "green"],
    [17, "green"],
    [18, "orange"],
    [19, "green"],
    [20, "green"],
  ];
  return Object.fromEntries(
    entries
      .filter(([day]) => day <= today)
      .map(([day, status]) => [
        `${year}-${month}-${String(day).padStart(2, "0")}`,
        { status, notes: "" },
      ]),
  );
};

// Get screen width for responsive sizing
const screenWidth = Dimensions.get("window").width;
// Calculate the size of a single day cell for a 7-column grid with padding
const totalHorizontalPadding = 40; // 20px on each side of the main calendar container
const gap = 5; // Gap between days
const dayCellSize = Math.floor((screenWidth - totalHorizontalPadding - 6 * gap) / 7);

// --- MOCK DATA & TYPES ---

// Type for the status of a habit on a given day
type HabitStatus = "green" | "orange" | "red" | "grey";

interface HabitDay {
  date?: Date; // Keep this optional just in case
  dateString: string; // Add this as the primary identifier
  status: HabitStatus;
  notes?: string;
}

const MOCK_HABIT_TITLE = "Daily 30-Minute Run";

// Habit Status Colors
const STATUS_COLORS = {
  green: "#2ECC71", // Positive/Success
  orange: "#E67E22", // Difficult/Partial
  red: "#E74C3C", // Failure/Missed
};

// --- UTILITY FUNCTIONS ---

const getMonthName = (date: Date) => date.toLocaleString("default", { month: "long" });

/**
 * Calculates the day structure for the given month/year.
 */
const getDaysInMonth = (year: number, month: number) => {
  const date = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const firstDayIndex = date.getDay() === 0 ? 6 : date.getDay() - 1;

  const days: (number | null)[] = [];

  // 1. Add leading empty spaces
  for (let i = 0; i < firstDayIndex; i++) {
    days.push(null);
  }

  // 2. Add actual days of the month
  for (let day = 1; day <= daysInMonth; day++) {
    days.push(day);
  }

  // 3. Add trailing empty spaces
  const totalCells = days.length;
  const trailingPadding = (7 - (totalCells % 7)) % 7;
  for (let i = 0; i < trailingPadding; i++) {
    days.push(null);
  }

  return days;
};

// --- COMPONENTS ---

// Interface for DayCell props
interface DayCellProps {
  day: number | null;
  year: number;
  month: number;
  status: HabitStatus;
  onDayPress: (dayData: HabitDay) => void;
}

/**
 * Renders a single calendar day cell.
 */
const DayCell: React.FC<DayCellProps> = ({ day, year, month, status, onDayPress }) => {
  const { colors } = useTheme();
  const calendarStyles = useThemedStyles(makeCalendarStyles);
  if (day === null) {
    return <View style={calendarStyles.dayCellBlank} />;
  }

  const color = status === "grey" ? colors.untracked : STATUS_COLORS[status];

  // Convert day/month/year to a full Date object
  const fullDate = new Date(year, month, day);

  const handleDayClick = () => {
    // Create the string immediately where the numbers are pure
    const dateKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

    const dayData: any = {
      dateString: dateKey, // Use a string, not a Date object
      status: status,
    };
    onDayPress(dayData);
  };

  const isToday = fullDate.toDateString() === new Date().toDateString();
  const textColor =
    status === "grey" ? calendarStyles.dayText_grey.color : calendarStyles.dayText.color;

  return (
    <TouchableOpacity
      style={[
        calendarStyles.dayCell,
        { backgroundColor: color },
        isToday && { borderColor: Colors.light.tint, borderWidth: 2 }, // Highlight today
      ]}
      onPress={handleDayClick}
      activeOpacity={0.7}
      // Allows clicking any tracked day or today
      disabled={false}
    >
      <Text style={{ ...calendarStyles.dayText, color: textColor }}>{day}</Text>
    </TouchableOpacity>
  );
};

// Interface for CalendarView props
interface CalendarViewProps {
  onDayPress: (dayData: HabitDay) => void;
  habitLogs: HabitLogs;
}

/**
 * Main calendar view with month navigation.
 */
const CalendarView: React.FC<CalendarViewProps> = ({ onDayPress, habitLogs }) => {
  const { colors } = useTheme();
  const calendarStyles = useThemedStyles(makeCalendarStyles);
  // Start date (March 2026 as seen in the screenshot)
  const [currentDate, setCurrentDate] = useState(new Date());

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const handlePrevMonth = () => {
    setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  // Memoize the day calculation to avoid unnecessary re-renders
  const days = useMemo(() => getDaysInMonth(year, month), [year, month]);
  const monthYearString = `${getMonthName(currentDate)} ${year}`;

  const dayLabels = ["M", "T", "W", "Th", "F", "S", "Su"];

  return (
    <View style={calendarStyles.calendarContainer}>
      {/* Month/Year Header with Navigation */}
      <View style={calendarStyles.monthHeader}>
        <TouchableOpacity onPress={handlePrevMonth} style={calendarStyles.navButton}>
          <FontAwesome name="caret-left" size={24} color={colors.ink} />
        </TouchableOpacity>
        <Text style={calendarStyles.monthTitle}>{monthYearString}</Text>
        <TouchableOpacity onPress={handleNextMonth} style={calendarStyles.navButton}>
          <FontAwesome name="caret-right" size={24} color={colors.ink} />
        </TouchableOpacity>
      </View>

      {/* Day Labels (M, T, W, Th, F, S, Su) */}
      <View style={calendarStyles.dayLabelsRow}>
        {dayLabels.map((label) => (
          <Text key={label} style={calendarStyles.dayLabelText}>
            {label}
          </Text>
        ))}
      </View>

      {/* Day Grid */}
      <View style={calendarStyles.dayGrid}>
        {days.map((day, index) => {
          const dateKey = day
            ? `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
            : "";
          const savedData = habitLogs[dateKey];

          return (
            <DayCell
              key={index}
              day={day}
              year={year}
              month={month}
              // Access .status from the object, or default to "grey"
              status={savedData ? savedData.status : "grey"}
              onDayPress={onDayPress}
            />
          );
        })}
      </View>
    </View>
  );
};

/**
 * Habit Tracking Selector
 * 🔥 Updated to accept a 'title' prop
 */
const HabitTrackerSection: React.FC<{ title: string; onPress: () => void }> = ({
  title,
  onPress,
}) => {
  const calendarStyles = useThemedStyles(makeCalendarStyles);
  return (
    <TouchableOpacity style={calendarStyles.habitTrackerBox} onPress={onPress}>
      <Text style={calendarStyles.habitTrackerLabel}>Tracking Habit:</Text>
      <Text style={calendarStyles.habitTrackerName}>{title}</Text>
      <Text style={{ color: Colors.light.tint, marginTop: 5, fontSize: 12 }}>Tap to change</Text>
    </TouchableOpacity>
  );
};

/** Full-screen list for choosing which habit the calendar tracks. */
const HabitPicker: React.FC<{
  visible: boolean;
  habits: any[];
  headerColor: string;
  onClose: () => void;
  onPick: (habit: any) => void;
}> = ({ visible, habits, headerColor, onClose, onPick }) => {
  const pickerStyles = useThemedStyles(makePickerStyles);
  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <View style={pickerStyles.container}>
        {/* Header */}
        <View style={[pickerStyles.header, { backgroundColor: headerColor }]}>
          <TouchableOpacity onPress={onClose}>
            <Text style={pickerStyles.headerCancel}>Cancel</Text>
          </TouchableOpacity>
          <Text style={pickerStyles.headerTitle}>Select a Habit</Text>
          <View style={{ width: 60 }} />
        </View>

        {/* Habit List */}
        <View style={pickerStyles.controlSection}>
          <Text style={pickerStyles.sectionTitle}>YOUR HABITS</Text>
          <View style={pickerStyles.listContainer}>
            <ScrollView>
              {habits.map((habit, index) => (
                <TouchableOpacity
                  key={habit.id}
                  style={[
                    pickerStyles.habitRow,
                    index < habits.length - 1 && pickerStyles.habitRowBorder,
                  ]}
                  onPress={() => onPick(habit)}
                >
                  <Text style={pickerStyles.habitTitle}>{habit.title}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </View>
    </Modal>
  );
};

/** Numbers for the character header, with placeholders until the profile loads. */
const headerStats = (profile: Profile | null) => {
  const level = profile?.level ?? 1;
  return {
    level,
    currentHealth: profile?.current_health ?? 0,
    maxHealth: profile?.max_health ?? 100,
    currentEnergy: profile?.current_energeia ?? 0,
    maxEnergy: energeiaForLevel(level),
  };
};

/** The tutorial fills an empty calendar with sample days, and never hides real ones. */
const logsToShow = (logs: HabitLogs, isTutorial: boolean) =>
  isTutorial && Object.keys(logs).length === 0 ? buildTutorialMockLogs() : logs;

const NO_DAY: Omit<HabitDay, "dateString"> = { status: "grey" };

// --- MAIN TAB SCREEN ---

export default function CalendarTabScreen() {
  const { seasonColor, seasonBackground } = useSeason();
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [selectedDayData, setSelectedDayData] = useState<HabitDay | null>(null);
  const [myHabits, setMyHabits] = useState<any[]>([]);
  const [selectedHabit, setSelectedHabit] = useState<any>(null);
  const [habitLogs, setHabitLogs] = useState<HabitLogs>({});
  const [userId, setUserId] = useState<string | null>(null);
  const [isPickerVisible, setIsPickerVisible] = useState(false);
  const [showTutorialMocks, setShowTutorialMocks] = useState(false);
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

  // Keyed on the id rather than the habit object. refreshData() refetches the
  // habit list on every focus, and while setSelectedHabit((prev) => prev ?? ...)
  // happens to preserve the existing object today, that is incidental — any
  // change that reassigns the selection from the fresh list would start
  // refetching logs on every focus. The id says what this actually depends on.
  const selectedHabitId = selectedHabit?.id ?? null;

  const fetchLogs = useCallback(async () => {
    if (!selectedHabitId) return;
    const { data } = await supabase
      .from("habit_logs")
      .select("log_date, status, notes")
      .eq("habit_id", selectedHabitId);

    const logMap = data?.reduce((acc: any, curr: any) => {
      // Store the whole object so we have status AND notes
      acc[curr.log_date] = { status: curr.status, notes: curr.notes };
      return acc;
    }, {});
    setHabitLogs(logMap || {});
  }, [selectedHabitId]);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      const refreshData = async () => {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const id = session?.user?.id;

        if (id && isActive) {
          setUserId(id);
          refreshProfile();
          hasTutorialBeenSeen(id).then((seen) => {
            if (isActive) setShowTutorialMocks(!seen);
          });

          // Always refresh habit list to pick up reordering changes
          const { data: habits } = await supabase
            .from("user_habits")
            .select("*")
            .order("order_index", { ascending: true, nullsFirst: false })
            .order("created_at", { ascending: false });
          if (habits && habits.length > 0 && isActive) {
            setMyHabits(habits);
            // Only default to first habit on initial load — preserve selection after that
            setSelectedHabit((prev: any) => prev ?? habits[0]);
          }
        }
      };

      refreshData();
      // Logs are refetched on focus too, not just when the selection changes.
      // Habits are scored on the Habits tab, so without this the calendar shows
      // yesterday's colours until the habit is re-picked or the app restarts.
      // Safe to call from a second effect only because fetchLogs is memoised —
      // as a bare function it was recreated every render and would have looped.
      fetchLogs();
      return () => {
        isActive = false;
      };
    }, [refreshProfile, fetchLogs]),
  );

  // Runs when the selected habit changes. fetchLogs has to be declared above
  // this: a dependency array is evaluated during render, so naming a const
  // defined further down would hit the temporal dead zone.
  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  //handles save logs
  const handleSaveLog = async (status: HabitStatus, notes: string) => {
    if (!selectedHabit || !userId || !selectedDayData) return;

    const dateString = selectedDayData.dateString; // Pure string from our state

    // 1. OPTIMISTIC UPDATE: Update UI immediately
    setHabitLogs((prev) => ({
      ...prev,
      [dateString]: { status, notes },
    }));

    // 2. Background Sync
    const { error } = await supabase.from("habit_logs").upsert(
      {
        habit_id: selectedHabit.id,
        user_id: userId,
        log_date: dateString,
        status: status,
        notes: notes,
      },
      { onConflict: "habit_id, log_date" },
    );

    if (error) {
      // If it fails, refresh from DB to revert the UI
      await fetchLogs();
    } else {
      setIsModalVisible(false);
      // Keep streak_level in sync with what the calendar shows
      recomputeStreak(selectedHabit.id, userId, selectedHabit.reset_frequency);
    }
  };

  /**
   * Handler function called when a calendar day is pressed.
   */
  const handleDayPress = (dayData: any) => {
    const dateKey = dayData.dateString; // No more getFullYear() calls here!
    const savedData = habitLogs[dateKey];
    const modalDate = new Date(`${dateKey}T00:00:00`);

    setSelectedDayData({
      dateString: dateKey,
      date: modalDate, // Fallback so 'date' isn't missing
      status: savedData?.status || "grey",
      notes: savedData?.notes || "",
    });

    setIsModalVisible(true);
  };

  const handleModalClose = () => {
    // Here you would typically also trigger a data refresh for the calendar view
    setIsModalVisible(false);
    setSelectedDayData(null);
  };

  const selectedDay = selectedDayData ?? NO_DAY;
  const habitTitle = selectedHabit?.title || MOCK_HABIT_TITLE;

  return (
    <Screen style={styles.container}>
      {/* 1. Character Stats Header */}
      <CharacterStats
        backgroundImageSource={seasonBackground}
        characterImageSource={resolveCharacterImage(profile?.character_image_path)}
        equippedCharacterSet={equippedCharacterSet}
        {...headerStats(profile)}
        equippedOverlays={equippedOverlays}
        animalCompanion={animalCompanion}
        petName={petName}
        petTappedToday={petTappedToday}
        onPetTap={handlePetTap}
        wallItems={wallItems}
        floorItems={floorItems}
        handItems={handItems}
        characterBgColors={characterBgColors}
      />

      {/* 2. Scrollable Content (Calendar and Habit Tracker) */}
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <CalendarView
          onDayPress={handleDayPress}
          habitLogs={logsToShow(habitLogs, showTutorialMocks)}
        />
        <HabitTrackerSection
          // This ensures the title at the bottom matches the habit you're actually viewing
          title={habitTitle}
          onPress={() => setIsPickerVisible(true)}
        />
      </ScrollView>

      {/* 3. RENDER THE MODAL COMPONENT */}
      <DailyLogModal
        isVisible={isModalVisible}
        onClose={handleModalClose}
        date={selectedDay.date ?? null}
        initialStatus={selectedDay.status}
        // 🔥 FIX: Pass the notes from your state to the modal
        initialNotes={selectedDay.notes ?? ""}
        habitTitle={habitTitle}
        onSave={handleSaveLog}
      />
      {/* Habit Selection Modal */}
      <HabitPicker
        visible={isPickerVisible}
        habits={myHabits}
        headerColor={seasonColor}
        onClose={() => setIsPickerVisible(false)}
        onPick={(habit) => {
          setSelectedHabit(habit);
          setIsPickerVisible(false);
        }}
      />
    </Screen>
  );
}

// --- CALENDAR STYLES ---

const styles = StyleSheet.create({
  container: {
    flex: 1,
    // Fix: Assuming the navigation header is handled by the router/stack.
    // If the entire view is showing the modal header, ensure no absolute positioning here
    // that covers the navigation bar. But based on the previous context,
    // we're assuming the router handles the "Calendar" title.
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 10,
    paddingBottom: 20,
    alignItems: "center",
    width: "100%",
  },
});

const makeCalendarStyles = (colors: Palette) =>
  StyleSheet.create({
    calendarContainer: {
      width: "100%",
      paddingHorizontal: 10,
      paddingTop: 10,
      backgroundColor: "transparent",
    },
    // --- Header ---
    monthHeader: {
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
      marginBottom: 8,
    },
    monthTitle: {
      fontSize: 26,
      fontWeight: "bold",
      color: colors.ink,
      marginHorizontal: 10,
    },
    navButton: {
      padding: 10,
    },
    navText: {
      fontSize: 24,
      fontWeight: "bold",
      color: colors.ink,
    },
    // --- Day Labels ---
    dayLabelsRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      paddingHorizontal: 0,
      marginBottom: 5,
    },
    dayLabelText: {
      width: dayCellSize,
      textAlign: "center",
      fontWeight: "bold",
      color: colors.textMuted,
    },
    // --- Day Grid ---
    dayGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      columnGap: gap,
      rowGap: gap,
    },
    dayCell: {
      width: dayCellSize,
      height: dayCellSize,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.1,
      shadowRadius: 1,
      elevation: 1,
    },
    dayCellBlank: {
      width: dayCellSize,
      height: dayCellSize,
      backgroundColor: "transparent",
    },
    dayText: {
      fontSize: 18,
      fontWeight: "bold",
      color: "white",
    },
    // Override for grey/untracked days to have dark text
    dayText_grey: {
      color: colors.ink,
    },
    // --- Habit Tracker ---
    habitTrackerBox: {
      marginTop: 10,
      padding: 10,
      width: "90%",
      alignItems: "center",
    },
    habitTrackerLabel: {
      fontSize: 11,
      color: colors.textMuted,
      marginBottom: 3,
    },
    habitTrackerName: {
      fontSize: 20,
      fontWeight: "bold",
      color: colors.ink,
    },
  });

// --- HABIT PICKER MODAL STYLES ---
const makePickerStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.surfaceMuted,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 15,
      paddingBottom: 15,
      paddingTop: Platform.OS === "ios" ? 55 : 15,
    },
    headerTitle: {
      color: "#fff",
      fontSize: 18,
      fontWeight: "bold",
    },
    headerCancel: {
      color: "#fff",
      fontSize: 16,
    },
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
    listContainer: {
      backgroundColor: colors.surface,
      borderRadius: 10,
      overflow: "hidden",
    },
    habitRow: {
      paddingVertical: 18,
      paddingHorizontal: 15,
    },
    habitRowBorder: {
      borderBottomWidth: 1,
      borderBottomColor: colors.divider,
    },
    habitTitle: {
      fontSize: 18,
      color: colors.ink,
      fontWeight: "500",
    },
  });
