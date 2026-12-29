import type { Palette } from "@/constants/Colors";
import { useTheme, useThemedStyles } from "@/components/useTheme";
import { Screen, Text, View } from "@/components/Themed";
import { MAX_FEEDBACK_LENGTH } from "@/utils/textLimits";
import { supabase } from "@/utils/supabase";
import { useSeason } from "@/contexts/SeasonContext";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
} from "react-native";
import React, { useState } from "react";

const ABOUT_DATA = [
  {
    title: null,
    items: [
      { id: "feedback", label: "Send Feedback", detail: null, action: "modal" },
      { id: "bug", label: "Report a Bug", detail: null, action: "modal" },
      { id: "review", label: "Leave Review", detail: null, action: "review" },
    ],
  },
  {
    title: null,
    items: [
      { id: "website", label: "Website", detail: "TBD", action: "link" },
      { id: "twitter", label: "Twitter", detail: "@ThatsMyChad", action: "link" },
      { id: "linkedin", label: "LinkedIn", detail: "chad-zimmerman-codes", action: "link" },
      { id: "github", label: "Github", detail: "@chadzimmerman", action: "link" },
    ],
  },
];

interface AboutItem {
  id: string;
  label: string;
  detail: string | null;
  action: string;
}

interface AboutSectionData {
  title: string | null;
  items: AboutItem[];
}

// ── Feedback Modal ────────────────────────────────────────────────────────────
const FeedbackModal = ({
  visible,
  type,
  onClose,
}: {
  visible: boolean;
  type: "feedback" | "bug";
  onClose: () => void;
}) => {
  const { colors } = useTheme();
  const modalStyles = useThemedStyles(makeModalStyles);
  const { seasonColor } = useSeason();
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const placeholder =
    type === "bug"
      ? "Describe the bug...\n\nSteps to reproduce:\n\nDevice / iOS version:"
      : "Share your thoughts, ideas, or suggestions...";

  const handleSubmit = async () => {
    if (!message.trim()) {
      Alert.alert("Empty", "Please write something before submitting.");
      return;
    }

    setSubmitting(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const { error } = await supabase.from("feedback").insert({
        user_id: session?.user.id ?? null,
        type,
        message: message.trim(),
      });

      if (error) throw error;

      Alert.alert(
        type === "bug" ? "Bug Reported" : "Feedback Sent",
        "Thank you! Your message has been received.",
        [
          {
            text: "OK",
            onPress: () => {
              setMessage("");
              onClose();
            },
          },
        ],
      );
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <KeyboardAvoidingView
        style={modalStyles.container}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={modalStyles.header}>
          <TouchableOpacity onPress={onClose} disabled={submitting}>
            <Text style={modalStyles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <Text style={modalStyles.title}>{type === "bug" ? "Report a Bug" : "Send Feedback"}</Text>
          <TouchableOpacity onPress={handleSubmit} disabled={submitting}>
            {submitting ? (
              <ActivityIndicator color={seasonColor} />
            ) : (
              <Text style={[modalStyles.submitText, { color: seasonColor }]}>Send</Text>
            )}
          </TouchableOpacity>
        </View>

        <TextInput
          style={modalStyles.input}
          multiline
          placeholder={placeholder}
          placeholderTextColor={colors.hint}
          value={message}
          onChangeText={setMessage}
          maxLength={MAX_FEEDBACK_LENGTH}
          autoFocus
          textAlignVertical="top"
        />
      </KeyboardAvoidingView>
    </Modal>
  );
};

// ── Links ─────────────────────────────────────────────────────────────────────

const PROFILE_URLS: Record<string, string> = {
  website: "https://",
  twitter: "https://twitter.com/",
  github: "https://github.com/",
  linkedin: "https://www.linkedin.com/in/",
};

/** The page an item opens, or null while its address is still to be decided. */
const linkFor = ({ id, detail }: AboutItem): string | null => {
  const base = PROFILE_URLS[id];
  if (!base || !detail || detail === "TBD") return null;
  return base + detail.replace("@", "");
};

// ── Section List ──────────────────────────────────────────────────────────────
const AboutSection = ({
  section,
  onOpenModal,
}: {
  section: AboutSectionData;
  onOpenModal: (type: "feedback" | "bug") => void;
}) => {
  const aboutStyles = useThemedStyles(makeAboutStyles);
  const handlePress = (item: AboutItem) => {
    if (item.action === "modal") {
      onOpenModal(item.id as "feedback" | "bug");
      return;
    }

    if (item.action === "link") {
      const url = linkFor(item);
      if (url) Linking.openURL(url).catch(() => {});
      return;
    }

    if (item.id === "review") {
      Alert.alert("Coming Soon", "App Store review link will be added once we're live!");
    }
  };

  return (
    <View style={aboutStyles.sectionContainer}>
      <View style={aboutStyles.list}>
        {section.items.map((item, index) => (
          <TouchableOpacity
            key={item.id}
            style={[aboutStyles.item, index < section.items.length - 1 && aboutStyles.separator]}
            onPress={() => handlePress(item)}
          >
            <Text style={aboutStyles.label}>{item.label}</Text>
            {item.detail && <Text style={aboutStyles.detailText}>{item.detail}</Text>}
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
};

export const options = {
  title: "About",
  headerBackTitle: "Settings",
  headerBackTitleVisible: true,
};

// ── Main Screen ───────────────────────────────────────────────────────────────
export default function AboutScreen() {
  const aboutStyles = useThemedStyles(makeAboutStyles);
  const { seasonColor } = useSeason();
  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState<"feedback" | "bug">("feedback");

  const openModal = (type: "feedback" | "bug") => {
    setModalType(type);
    setModalVisible(true);
  };

  return (
    <Screen style={aboutStyles.container}>
      <ScrollView style={aboutStyles.scrollView}>
        <View style={[aboutStyles.banner, { backgroundColor: seasonColor }]}>
          <Image
            source={require("../../../assets/sprites/animals/new_animals/hen.png")}
            style={{ width: 80, height: 80 }}
            resizeMode="contain"
          />
          <Text style={aboutStyles.versionText}>Version 0.2.3 (Beta)</Text>
        </View>

        {ABOUT_DATA.map((section, index) => (
          <AboutSection key={index} section={section} onOpenModal={openModal} />
        ))}
      </ScrollView>

      <FeedbackModal
        visible={modalVisible}
        type={modalType}
        onClose={() => setModalVisible(false)}
      />
    </Screen>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const makeModalStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.surfaceMuted,
    },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingTop: 20,
      paddingBottom: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.divider,
      backgroundColor: colors.surface,
    },
    title: {
      fontSize: 16,
      fontWeight: "600",
      color: colors.text,
    },
    cancelText: {
      fontSize: 16,
      color: colors.caption,
    },
    submitText: {
      fontSize: 16,
      fontWeight: "600",
    },
    input: {
      flex: 1,
      margin: 16,
      padding: 14,
      backgroundColor: colors.surface,
      borderRadius: 10,
      fontSize: 15,
      color: colors.text,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.divider,
    },
  });

const makeAboutStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.surfaceMuted,
    },
    scrollView: {
      flex: 1,
    },
    banner: {
      paddingVertical: 30,
      alignItems: "center",
      marginBottom: 10,
      borderBottomLeftRadius: 10,
      borderBottomRightRadius: 10,
    },
    logo: {
      color: "#FFFFFF",
      marginBottom: 10,
    },
    versionText: {
      color: "#FFFFFF",
      fontSize: 16,
      fontWeight: "600",
    },
    sectionContainer: {
      width: "100%",
      paddingHorizontal: 15,
      paddingVertical: 10,
    },
    list: {
      backgroundColor: colors.surface,
      borderRadius: 10,
      overflow: "hidden",
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.divider,
    },
    item: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingVertical: 12,
      paddingHorizontal: 15,
      backgroundColor: colors.surface,
    },
    separator: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.divider,
    },
    label: {
      fontSize: 16,
      flex: 1,
      color: colors.text,
    },
    detailText: {
      fontSize: 16,
      color: colors.hint,
      fontWeight: "500",
    },
  });
