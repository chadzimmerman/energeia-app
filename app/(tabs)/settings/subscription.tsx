import type { Palette } from "@/constants/Colors";
import { Screen, Text as ThemedText, View as ThemedView } from "@/components/Themed";
import { useTheme, useThemedStyles } from "@/components/useTheme";
import { supabase } from "@/utils/supabase";
import { useSeason } from "@/contexts/SeasonContext";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";

interface SubscriptionProfile {
  is_subscriber: boolean;
  subscription_expires_at: string | null;
  subscription_started_at: string | null;
}

const BENEFITS = [
  {
    id: "guide",
    text: "Support an independent developer",
  },
  {
    id: "items",
    text: "Change your class or gender as many times as you want",
  },
  {
    id: "achievement",
    text: "Philanthropist achievement badge",
  },
  {
    id: "support",
    text: "Priority support for feedback and bug reports",
  },
  {
    id: "future",
    text: "Early access to all future premium features",
  },
];

const formatDate = (iso: string | null): string => {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
};

// --- SUBSCRIBER VIEW ---
function SubscriberView({ profile }: { profile: SubscriptionProfile }) {
  const { seasonColor } = useSeason();
  const subStyles = useMemo(() => makeSubStyles(seasonColor), [seasonColor]);

  return (
    <ScrollView style={subStyles.container} contentContainerStyle={{ paddingBottom: 40 }}>
      {/* Purple banner */}
      <View style={subStyles.banner}>
        <FontAwesome name="star" size={32} color="#FFC800" style={{ marginBottom: 8 }} />
        <Text style={subStyles.bannerTitle}>Active Subscriber</Text>
        <Text style={subStyles.bannerSubtitle}>Thank you for supporting Energe.ia</Text>
      </View>

      {/* Status rows */}
      <View style={subStyles.sectionContainer}>
        <View style={subStyles.list}>
          <View style={[subStyles.row, subStyles.separator]}>
            <Text style={subStyles.rowLabel}>Status</Text>
            <Text style={[subStyles.rowValue, subStyles.activeText]}>Active</Text>
          </View>
          <View style={[subStyles.row, subStyles.separator]}>
            <Text style={subStyles.rowLabel}>Member Since</Text>
            <Text style={subStyles.rowValue}>{formatDate(profile.subscription_started_at)}</Text>
          </View>
          <View style={subStyles.row}>
            <Text style={subStyles.rowLabel}>Renews</Text>
            <Text style={subStyles.rowValue}>{formatDate(profile.subscription_expires_at)}</Text>
          </View>
        </View>
      </View>

      {/* Benefits */}
      <View style={subStyles.sectionContainer}>
        <Text style={subStyles.sectionTitle}>Your Benefits</Text>
        <View style={subStyles.list}>
          {BENEFITS.map((benefit, index) => (
            <View
              key={benefit.id}
              style={[subStyles.benefitRow, index < BENEFITS.length - 1 && subStyles.separator]}
            >
              <FontAwesome
                name="check"
                size={14}
                color={seasonColor}
                style={{ marginRight: 12, marginTop: 2 }}
              />
              <Text style={subStyles.benefitText}>{benefit.text}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Management note */}
      <View style={subStyles.sectionContainer}>
        <View style={subStyles.list}>
          <View style={subStyles.row}>
            <Text style={subStyles.managementNote}>
              To manage or cancel, visit Settings → Apple ID → Subscriptions on your device.
            </Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

// --- COMING SOON VIEW (non-subscriber) ---
// v1 has no in-app purchases, so this screen shows no price and no purchase button.
// Bring the price and Subscribe button back when subscriptions ship (docs/RELEASE-NOTES-TODO.md).
const TEASERS = [
  "Exclusive seasonal items",
  "Special companions",
  "Supporting the game's development",
];

function UpsellView() {
  const { accent } = useTheme();
  const styles = useThemedStyles(makeUpsellStyles);

  return (
    <Screen style={styles.backdrop}>
      <ThemedView style={styles.card}>
        <ThemedView style={[styles.cardHeader, { backgroundColor: accent }]}>
          <FontAwesome name="star" size={30} color="#FFC800" style={{ marginBottom: 8 }} />
          <ThemedText style={styles.cardTitle}>Early Subscriber Benefits</ThemedText>
          <ThemedText style={styles.cardSubtitle}>Coming soon</ThemedText>
        </ThemedView>

        <ThemedView style={styles.body}>
          <ThemedText style={styles.bodyText}>
            The monastery's ledger is still being drawn up. Subscriptions are on the way, and early
            subscribers will get exclusive perks as thanks for helping the game grow. No payment is
            needed, and nothing is taken now.
          </ThemedText>
          <ThemedView style={styles.teaserList}>
            {TEASERS.map((teaser) => (
              <ThemedView key={teaser} style={styles.teaserRow}>
                <FontAwesome
                  name="check-circle"
                  size={16}
                  color={accent}
                  style={{ marginRight: 10, marginTop: 1 }}
                />
                <ThemedText style={styles.teaserText}>{teaser}</ThemedText>
              </ThemedView>
            ))}
          </ThemedView>
        </ThemedView>
      </ThemedView>
    </Screen>
  );
}

// --- MAIN SCREEN ---
export default function SubscriptionScreen() {
  const [profile, setProfile] = useState<SubscriptionProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      const load = async () => {
        setLoading(true);
        try {
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (!session?.user) return;

          const { data, error } = await supabase
            .from("profiles")
            .select("is_subscriber, subscription_expires_at, subscription_started_at")
            .eq("id", session.user.id)
            .single();

          if (error) throw error;
          setProfile(data);
        } catch (e: any) {
          console.error("Subscription fetch error:", e.message);
          setProfile({
            is_subscriber: false,
            subscription_expires_at: null,
            subscription_started_at: null,
          });
        } finally {
          setLoading(false);
        }
      };
      load();
    }, []),
  );

  if (loading) return <ActivityIndicator style={{ flex: 1 }} />;

  if (profile?.is_subscriber) {
    return <SubscriberView profile={profile} />;
  }

  return <UpsellView />;
}

// --- SUBSCRIBER STYLES ---
const makeSubStyles = (seasonColor: string) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: "#F0F0F0",
    },
    banner: {
      backgroundColor: seasonColor,
      paddingVertical: 30,
      alignItems: "center",
      borderBottomLeftRadius: 10,
      borderBottomRightRadius: 10,
      marginBottom: 10,
    },
    bannerTitle: {
      fontSize: 22,
      fontWeight: "bold",
      color: "#fff",
    },
    bannerSubtitle: {
      fontSize: 14,
      color: "rgba(255,255,255,0.8)",
      marginTop: 4,
    },
    sectionContainer: {
      paddingHorizontal: 15,
      paddingVertical: 8,
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: "bold",
      color: "#A9A9A9",
      textTransform: "uppercase",
      marginBottom: 5,
    },
    list: {
      backgroundColor: "#fff",
      borderRadius: 10,
      overflow: "hidden",
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: "#DCDCDC",
    },
    row: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingVertical: 13,
      paddingHorizontal: 15,
    },
    separator: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: "#DCDCDC",
    },
    rowLabel: {
      fontSize: 16,
      color: "#000",
    },
    rowValue: {
      fontSize: 15,
      color: "#888",
    },
    activeText: {
      color: "#2ECC71",
      fontWeight: "bold",
    },
    benefitRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      paddingVertical: 12,
      paddingHorizontal: 15,
    },
    benefitText: {
      fontSize: 15,
      color: "#333",
      flex: 1,
    },
    managementNote: {
      fontSize: 13,
      color: "#888",
      lineHeight: 20,
    },
  });

// --- COMING SOON STYLES ---
const makeUpsellStyles = (colors: Palette) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: colors.surfaceMuted,
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    card: {
      width: "100%",
      backgroundColor: colors.surface,
      borderRadius: 16,
      overflow: "hidden",
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.divider,
    },
    cardHeader: {
      paddingVertical: 24,
      alignItems: "center",
      paddingHorizontal: 20,
    },
    cardTitle: {
      fontSize: 22,
      fontWeight: "bold",
      color: "#fff",
    },
    cardSubtitle: {
      fontSize: 13,
      color: "rgba(255,255,255,0.85)",
      marginTop: 4,
      textAlign: "center",
    },
    body: {
      padding: 20,
      gap: 14,
      backgroundColor: colors.surface,
    },
    bodyText: {
      fontSize: 15,
      color: colors.ink,
      lineHeight: 22,
    },
    teaserList: {
      gap: 10,
    },
    teaserRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      backgroundColor: colors.surface,
    },
    teaserText: {
      fontSize: 15,
      color: colors.text,
      flex: 1,
      lineHeight: 21,
    },
  });
