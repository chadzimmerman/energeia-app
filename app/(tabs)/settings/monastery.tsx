import type { Palette } from "@/constants/Colors";
import { useTheme, useThemedStyles } from "@/components/useTheme";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  ImageSourcePropType,
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "@/utils/supabase";
import { grantAchievement } from "@/utils/grantAchievement";
import {
  MAX_INVITE_CODE_LENGTH,
  abandonGroupQuest,
  createGroup,
  joinGroup,
  leaveGroup,
  startGroupQuest,
  type JoinResult,
} from "@/utils/groups";
import { bundledImage } from "@/utils/imageSource";
import { resolveCharacterImage } from "@/utils/resolveCharacterImage";
import { displayText } from "@/utils/username";
import { resolveItemImage } from "@/utils/resolveItemImage";
import { energeiaForLevel } from "@/utils/leveling";
import { useFocusEffect } from "expo-router";

const CLASS_HUB_LABEL: Record<string, string> = {
  monk: "Monastery",
  noble: "Court",
  fighter: "Barracks",
};

const CLASS_HUB_DESCRIPTION: Record<string, string> = {
  monk: "A community of monks walking together in prayer and discipline.",
  noble: "A court of nobles bound together by honor and purpose.",
  fighter: "A company of warriors standing together in battle.",
};

const MAX_MEMBERS = 4;

/** What to tell a player whose join did not go through: a title and a message. */
const JOIN_PROBLEMS: Record<Exclude<JoinResult, "joined">, [string, string]> = {
  not_found: ["Not Found", "No group found with that code. Check and try again."],
  full: ["Group Full", `This group already has ${MAX_MEMBERS} members.`],
  already_in_group: ["Already in a Group", "Leave your current group before joining another."],
  rate_limited: ["Too Many Attempts", "Please wait an hour before trying another code."],
  unknown: ["Not Sure", "We could not check whether you joined. Open this page again to see."],
  failed: ["Could Not Join", "Something went wrong. Please try again in a moment."],
};

interface Group {
  id: string;
  name: string;
  invite_code: string;
}

interface Member {
  id: string;
  handle: string;
  player_class: string;
  level: number;
  current_health: number;
  max_health: number;
  current_energeia: number;
  character_image_path: string;
}

interface ActiveQuest {
  quest_id: number;
  current_count: number;
  title: string;
  quest_type: string;
  required_count: number;
  required_item_name: string;
  boss_difficulty: number | null;
  part_number: number;
  quest_image: string | null;
}

const QUEST_IMAGE_MAP: Record<string, ImageSourcePropType> = {
  "spring-cleaning-temp": require("@/assets/sprites/quests/spring-cleaning-temp.jpg"),
  "temp-witch": require("@/assets/sprites/quests/temp-witch.jpg"),
  "quest-placeholder": require("@/assets/sprites/quests/quest-placeholder.png"),
};

interface QuestScrollItem {
  inventoryId: string;
  quantity: number;
  itemName: string;
  imagePath: string;
  quest: { id: number; title: string };
}

// ── Mini stat bar ──────────────────────────────────────────────────────────
const MiniBar = ({ value, max, color }: { value: number; max: number; color: string }) => {
  const barStyles = useThemedStyles(makeBarStyles);
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  return (
    <View style={barStyles.track}>
      <View style={[barStyles.fill, { width: `${pct}%`, backgroundColor: color }]} />
      <Text style={barStyles.label}>
        {value}/{max}
      </Text>
    </View>
  );
};

// ── Member card ────────────────────────────────────────────────────────────
const MemberCard = ({ member }: { member: Member }) => {
  const cardStyles = useThemedStyles(makeCardStyles);
  const maxEnergy = energeiaForLevel(member.level);
  const charImg = resolveCharacterImage(member.character_image_path, member.level);
  const playerClass = displayText(member.player_class, "—");
  const classLabel = playerClass.charAt(0).toUpperCase() + playerClass.slice(1);

  return (
    <View style={cardStyles.card}>
      <Image source={charImg} style={cardStyles.portrait} resizeMode="contain" />
      <View style={cardStyles.info}>
        <Text style={cardStyles.handle} numberOfLines={1}>
          {displayText(member.handle, "Pilgrim")}
        </Text>
        <Text style={cardStyles.meta} numberOfLines={1}>
          {classLabel} · Lv {member.level ?? 1}
        </Text>
        <View style={cardStyles.barRow}>
          <Image
            source={require("@/assets/sprites/ui-elements/pixel-heart-icon.png")}
            style={cardStyles.barIcon}
          />
          <MiniBar
            value={member.current_health ?? 0}
            max={member.max_health ?? 20}
            color="#C81E32"
          />
        </View>
        <View style={cardStyles.barRow}>
          <Image
            source={require("@/assets/sprites/ui-elements/pixel-energy-icon.png")}
            style={cardStyles.barIcon}
          />
          <MiniBar value={member.current_energeia ?? 0} max={maxEnergy} color="#FFD700" />
        </View>
      </View>
    </View>
  );
};

// ── Quest card ─────────────────────────────────────────────────────────────
const ActiveQuestCard = ({ quest, onAbandon }: { quest: ActiveQuest; onAbandon: () => void }) => {
  const s = useThemedStyles(makeS);
  const image = bundledImage(QUEST_IMAGE_MAP, quest.quest_image ?? "");
  const isFight = quest.quest_type === "fight";
  return (
    <View style={s.questCard}>
      {image && <Image source={image} style={s.questImage} resizeMode="contain" />}
      <Text style={s.questTitle}>{quest.title}</Text>
      <Text style={s.questMeta}>
        Part {quest.part_number} ·{" "}
        {isFight ? `Boss Fight (Difficulty ${quest.boss_difficulty})` : "Collection"}
      </Text>
      <Text style={s.questItemLabel}>
        {quest.required_item_name}: {quest.current_count}/{quest.required_count}
      </Text>
      <View style={s.questBarTrack}>
        <View
          style={[
            s.questBarFill,
            {
              width: `${Math.min((quest.current_count / quest.required_count) * 100, 100)}%`,
              backgroundColor: isFight ? "#C81E32" : "#9370DB",
            },
          ]}
        />
      </View>
      <TouchableOpacity style={s.abandonBtn} onPress={onAbandon}>
        <Text style={s.abandonBtnText}>Abandon Quest</Text>
      </TouchableOpacity>
    </View>
  );
};

const NoActiveQuest = ({ hasScroll, hubLabel }: { hasScroll: boolean; hubLabel: string }) => {
  const s = useThemedStyles(makeS);
  return (
    <View style={s.questPlaceholder}>
      <Text style={s.questPlaceholderTitle}>No Active Quest</Text>
      <Text style={s.questPlaceholderText}>
        {hasScroll
          ? 'You have quest notices in your inventory. Tap "+ Add Quest" to begin one.'
          : `Complete positive habits to find a Help Wanted Notice. When someone in your ${hubLabel} finds one, they can start a quest for the whole group.`}
      </Text>
    </View>
  );
};

// ── Create / join modal ────────────────────────────────────────────────────
const GroupFormModal = ({
  visible,
  title,
  submitLabel,
  saving,
  onSubmit,
  onCancel,
  children,
}: {
  visible: boolean;
  title: string;
  submitLabel: string;
  saving: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  children: React.ReactNode;
}) => {
  const s = useThemedStyles(makeS);
  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={s.modalOverlay}>
        <View style={s.modalBox}>
          <Text style={s.modalTitle}>{title}</Text>
          {children}
          <TouchableOpacity
            style={[s.primaryBtn, saving && s.disabledBtn]}
            onPress={onSubmit}
            disabled={saving}
          >
            <Text style={s.primaryBtnText}>{submitLabel}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.cancelBtn} onPress={onCancel}>
            <Text style={s.cancelBtnText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

// ── Data ───────────────────────────────────────────────────────────────────
interface Party {
  group: Group | null;
  members: Member[];
  activeQuest: ActiveQuest | null;
}

const NO_PARTY: Party = { group: null, members: [], activeQuest: null };

async function fetchParty(groupId: string): Promise<Party> {
  const { data: group } = await supabase
    .from("groups")
    .select("id, name, invite_code")
    .eq("id", groupId)
    .single();

  const { data: members } = await supabase
    .from("profiles")
    .select(
      "id, handle, player_class, level, current_health, max_health, current_energeia, character_image_path",
    )
    .eq("group_id", groupId);

  return { group, members: members ?? [], activeQuest: await fetchActiveQuest(groupId) };
}

async function fetchActiveQuest(groupId: string): Promise<ActiveQuest | null> {
  const { data: row } = await supabase
    .from("group_story_progress")
    .select(
      "quest_id, current_count, group_quests(title, quest_type, required_count, required_item_name, boss_difficulty, part_number, quest_image)",
    )
    .eq("group_id", groupId)
    .eq("is_completed", false)
    .order("quest_id", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!row) return null;

  const quest = row.group_quests as unknown as Omit<ActiveQuest, "quest_id" | "current_count">;
  return {
    ...quest,
    quest_id: row.quest_id,
    current_count: row.current_count,
  };
}

/**
 * The quest notices in the player's inventory, one entry per quest they can start.
 *
 * Any notice can start any part-1 quest.
 */
async function fetchQuestScrolls(userId: string): Promise<QuestScrollItem[]> {
  const { data: scroll } = await supabase
    .from("items_master")
    .select("id, name, image_path")
    .eq("image_path", "help-wanted-scroll")
    .maybeSingle();
  if (!scroll) return [];

  const { data: held } = await supabase
    .from("user_inventory")
    .select("id, quantity")
    .eq("user_id", userId)
    .eq("item_master_id", scroll.id)
    .maybeSingle();
  if (!held || held.quantity <= 0) return [];

  const { data: quests } = await supabase
    .from("group_quests")
    .select("id, title")
    .eq("part_number", 1)
    .is("previous_part_id", null);

  return (quests ?? []).map(({ id, title }) => ({
    inventoryId: held.id,
    quantity: held.quantity,
    itemName: scroll.name,
    imagePath: scroll.image_path,
    quest: { id, title },
  }));
}

// ── Main screen ────────────────────────────────────────────────────────────
export default function MonasteryScreen() {
  const { colors } = useTheme();
  const s = useThemedStyles(makeS);
  const [userId, setUserId] = useState<string | null>(null);
  const [playerClass, setPlayerClass] = useState<string>("monk");
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [joinModalVisible, setJoinModalVisible] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [inviteCodeInput, setInviteCodeInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [activeQuest, setActiveQuest] = useState<ActiveQuest | null>(null);
  const [questScrolls, setQuestScrolls] = useState<QuestScrollItem[]>([]);
  const [questPickerVisible, setQuestPickerVisible] = useState(false);

  const hub = playerClass.toLowerCase();
  const hubLabel = CLASS_HUB_LABEL[hub] ?? "Monastery";
  const hubDesc = CLASS_HUB_DESCRIPTION[hub] ?? CLASS_HUB_DESCRIPTION.monk;

  const loadData = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);

    const { data: profile } = await supabase
      .from("profiles")
      .select("group_id, player_class")
      .eq("id", user.id)
      .single();

    if (!profile) {
      setLoading(false);
      return;
    }
    setPlayerClass(profile.player_class ?? "monk");

    const party = profile.group_id ? await fetchParty(profile.group_id) : NO_PARTY;
    setGroup(party.group);
    setMembers(party.members);
    setActiveQuest(party.activeQuest);

    setQuestScrolls(await fetchQuestScrolls(user.id));
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadData();
    }, [loadData]),
  );

  async function handleCreate() {
    const name = displayText(groupName, "");
    if (!name) {
      Alert.alert("Name Required", "Please enter a name for your group.");
      return;
    }
    setSaving(true);
    if (!(await createGroup(name))) {
      Alert.alert("Error", "Could not create group. Please try again.");
      setSaving(false);
      return;
    }

    if (userId) grantAchievement(userId, "first_friend");
    setSaving(false);
    setCreateModalVisible(false);
    setGroupName("");
    loadData();
  }

  async function handleJoin() {
    const code = inviteCodeInput.trim();
    if (!code) {
      Alert.alert("Code Required", "Enter the invite code from your friend.");
      return;
    }
    setSaving(true);
    const result = await joinGroup(code);
    if (result !== "joined") {
      Alert.alert(...JOIN_PROBLEMS[result]);
      setSaving(false);
      return;
    }

    if (userId) grantAchievement(userId, "first_friend");
    setSaving(false);
    setJoinModalVisible(false);
    setInviteCodeInput("");
    loadData();
  }

  async function handleStartQuest(scroll: QuestScrollItem) {
    if (!group) return;
    setQuestPickerVisible(false);
    Alert.alert(
      "Start Quest",
      `Use your ${scroll.itemName} to begin "${scroll.quest.title}"? The scroll will be consumed and cannot be recovered.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Begin Quest",
          onPress: async () => {
            if (!(await startGroupQuest(scroll.quest.id))) {
              Alert.alert("Error", "Could not start quest. Please try again.");
              return;
            }
            loadData();
          },
        },
      ],
    );
  }

  async function handleAbandonQuest() {
    Alert.alert(
      "Abandon Quest",
      "End this quest for the whole group? Progress will be lost and the scroll will not be returned.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Abandon",
          style: "destructive",
          onPress: async () => {
            if (!activeQuest) return;
            if (!(await abandonGroupQuest(activeQuest.quest_id))) {
              Alert.alert("Error", "Could not abandon the quest. Please try again.");
              return;
            }
            setActiveQuest(null);
          },
        },
      ],
    );
  }

  async function handleLeave() {
    Alert.alert(
      "Leave Group",
      `Are you sure you want to leave ${displayText(group?.name, hubLabel)}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Leave",
          style: "destructive",
          onPress: async () => {
            if (!(await leaveGroup())) {
              Alert.alert("Error", "Could not leave the group. Please try again.");
              return;
            }
            setGroup(null);
            setMembers([]);
          },
        },
      ],
    );
  }

  async function handleShare() {
    if (!group) return;
    await Share.share({
      message: `Join my ${hubLabel} in Energe.ia!\nInvite code: ${group.invite_code}`,
    });
  }

  if (loading) return <ActivityIndicator style={{ flex: 1 }} />;

  return (
    <ScrollView style={s.container} contentContainerStyle={s.content}>
      <Text style={s.screenTitle}>{hubLabel}</Text>
      <Text style={s.description}>{hubDesc}</Text>

      {!group ? (
        <View style={s.noGroupContainer}>
          <Text style={s.noGroupText}>
            You are not part of a group yet. Create one or join a friend's to work on quests
            together.
          </Text>
          <TouchableOpacity style={s.primaryBtn} onPress={() => setCreateModalVisible(true)}>
            <Text style={s.primaryBtnText}>Create a Group</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.secondaryBtn} onPress={() => setJoinModalVisible(true)}>
            <Text style={s.secondaryBtnText}>Join with Invite Code</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View>
          {/* Group info card */}
          <View style={s.groupCard}>
            <Text style={s.groupName} numberOfLines={2}>
              {displayText(group.name, hubLabel)}
            </Text>
            <Text style={s.inviteLabel}>Invite Code</Text>
            <Text style={s.inviteCode} numberOfLines={1} adjustsFontSizeToFit>
              {group.invite_code}
            </Text>
            <TouchableOpacity style={s.shareBtn} onPress={handleShare}>
              <Text style={s.shareBtnText}>Share Invite</Text>
            </TouchableOpacity>
          </View>

          <Text style={s.sectionHeader}>
            Members ({members.length}/{MAX_MEMBERS})
          </Text>
          {members.map((m) => (
            <MemberCard key={m.id} member={m} />
          ))}

          {/* Quest section */}
          <View style={s.sectionHeaderRow}>
            <Text style={s.sectionHeader}>Group Quest</Text>
            {!activeQuest && questScrolls.length > 0 && (
              <TouchableOpacity style={s.addQuestBtn} onPress={() => setQuestPickerVisible(true)}>
                <Text style={s.addQuestBtnText}>+ Add Quest</Text>
              </TouchableOpacity>
            )}
          </View>
          {activeQuest ? (
            <ActiveQuestCard quest={activeQuest} onAbandon={handleAbandonQuest} />
          ) : (
            <NoActiveQuest hasScroll={questScrolls.length > 0} hubLabel={hubLabel} />
          )}

          <TouchableOpacity style={s.leaveBtn} onPress={handleLeave}>
            <Text style={s.leaveBtnText}>Leave Group</Text>
          </TouchableOpacity>
        </View>
      )}

      <GroupFormModal
        visible={createModalVisible}
        title={`Name Your ${hubLabel}`}
        submitLabel={saving ? "Creating..." : "Create"}
        saving={saving}
        onSubmit={handleCreate}
        onCancel={() => {
          setCreateModalVisible(false);
          setGroupName("");
        }}
      >
        <TextInput
          style={s.input}
          placeholder='e.g. "The Desert Fathers"'
          placeholderTextColor={colors.hint}
          value={groupName}
          onChangeText={setGroupName}
          maxLength={40}
        />
      </GroupFormModal>

      <GroupFormModal
        visible={joinModalVisible}
        title="Join a Group"
        submitLabel={saving ? "Joining..." : "Join"}
        saving={saving}
        onSubmit={handleJoin}
        onCancel={() => {
          setJoinModalVisible(false);
          setInviteCodeInput("");
        }}
      >
        <Text style={s.modalSubtext}>Enter the invite code from a friend.</Text>
        <TextInput
          style={[s.input, s.codeInput]}
          placeholder="Invite code"
          placeholderTextColor={colors.hint}
          value={inviteCodeInput}
          onChangeText={(t) => setInviteCodeInput(t.toUpperCase())}
          maxLength={MAX_INVITE_CODE_LENGTH}
          autoCapitalize="characters"
        />
      </GroupFormModal>

      {/* Quest Picker Modal */}
      <Modal visible={questPickerVisible} transparent animationType="slide">
        <View style={s.modalOverlay}>
          <View style={s.modalBox}>
            <Text style={s.modalTitle}>Choose a Quest</Text>
            <Text style={s.modalSubtext}>
              Select a notice from your inventory to begin a quest for your group.
            </Text>
            {questScrolls.map((scroll) => (
              <TouchableOpacity
                key={scroll.inventoryId}
                style={s.scrollPickerRow}
                onPress={() => handleStartQuest(scroll)}
              >
                <Image
                  source={resolveItemImage(scroll.imagePath)}
                  style={s.scrollPickerImage}
                  resizeMode="contain"
                />
                <View style={s.scrollPickerInfo}>
                  <Text style={s.scrollPickerName}>{scroll.itemName}</Text>
                  <Text style={s.scrollPickerQuest}>{scroll.quest.title}</Text>
                  <Text style={s.scrollPickerQty}>x{scroll.quantity} in inventory</Text>
                </View>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={s.cancelBtn} onPress={() => setQuestPickerVisible(false)}>
              <Text style={s.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

// ── Member card styles ─────────────────────────────────────────────────────
const makeCardStyles = (colors: Palette) =>
  StyleSheet.create({
    card: {
      flexDirection: "row",
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: colors.divider,
      padding: 12,
      marginBottom: 10,
      alignItems: "center",
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.08,
      shadowRadius: 3,
      elevation: 3,
    },
    portrait: {
      width: 72,
      height: 72,
      backgroundColor: colors.surface,
      borderRadius: 8,
      borderWidth: 2,
      borderColor: colors.borderStrong,
      marginRight: 12,
    },
    info: { flex: 1, gap: 4 },
    handle: { fontSize: 15, fontWeight: "700", color: colors.ink },
    meta: { fontSize: 12, color: colors.caption, marginBottom: 2 },
    barRow: { flexDirection: "row", alignItems: "center", gap: 6 },
    barIcon: { width: 16, height: 16, resizeMode: "contain" },
  });

const makeBarStyles = (colors: Palette) =>
  StyleSheet.create({
    track: {
      flex: 1,
      height: 16,
      backgroundColor: colors.track,
      borderRadius: 4,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: colors.borderStrong,
      justifyContent: "center",
    },
    fill: {
      position: "absolute",
      left: 0,
      top: 0,
      bottom: 0,
      borderRadius: 3,
    },
    label: {
      fontSize: 9,
      color: colors.ink,
      textAlign: "center",
      fontWeight: "600",
      zIndex: 1,
    },
  });

// ── Screen styles ──────────────────────────────────────────────────────────
const makeS = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.surfaceMuted },
    content: { padding: 16, paddingBottom: 60 },
    screenTitle: { fontSize: 26, fontWeight: "bold", color: colors.ink, marginBottom: 4 },
    description: { fontSize: 14, color: colors.caption, marginBottom: 20, lineHeight: 20 },
    noGroupContainer: { gap: 12 },
    noGroupText: { fontSize: 15, color: colors.inkSoft, marginBottom: 8, lineHeight: 22 },
    primaryBtn: {
      backgroundColor: "#9370DB",
      borderRadius: 10,
      paddingVertical: 14,
      alignItems: "center",
    },
    disabledBtn: { opacity: 0.5 },
    primaryBtnText: { color: "#fff", fontWeight: "bold", fontSize: 15 },
    secondaryBtn: {
      borderColor: "#9370DB",
      borderWidth: 1.5,
      borderRadius: 10,
      paddingVertical: 14,
      alignItems: "center",
    },
    secondaryBtnText: { color: "#9370DB", fontWeight: "bold", fontSize: 15 },
    groupCard: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: colors.divider,
      padding: 20,
      marginBottom: 20,
      alignItems: "center",
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.08,
      shadowRadius: 3,
      elevation: 3,
    },
    groupName: { fontSize: 20, fontWeight: "bold", color: colors.ink, marginBottom: 10 },
    inviteLabel: {
      fontSize: 11,
      color: colors.caption,
      letterSpacing: 1.5,
      textTransform: "uppercase",
      marginBottom: 4,
    },
    inviteCode: {
      fontSize: 26,
      fontWeight: "bold",
      letterSpacing: 4,
      color: "#9370DB",
      marginBottom: 12,
    },
    shareBtn: {
      backgroundColor: "#9370DB",
      borderRadius: 8,
      paddingHorizontal: 24,
      paddingVertical: 10,
    },
    shareBtnText: { color: "#fff", fontWeight: "600" },
    sectionHeaderRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 10,
      marginTop: 4,
    },
    sectionHeader: {
      fontSize: 13,
      fontWeight: "bold",
      color: colors.caption,
      textTransform: "uppercase",
    },
    addQuestBtn: {
      backgroundColor: "#9370DB",
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 6,
    },
    addQuestBtnText: { color: "#fff", fontWeight: "600", fontSize: 13 },
    questPlaceholder: {
      borderWidth: 1,
      borderColor: colors.divider,
      borderRadius: 12,
      borderStyle: "dashed",
      padding: 24,
      alignItems: "center",
      marginTop: 20,
      marginBottom: 16,
      backgroundColor: colors.surface,
    },
    questPlaceholderTitle: {
      fontSize: 15,
      fontWeight: "bold",
      color: colors.hint,
      marginBottom: 6,
    },
    questPlaceholderText: {
      color: colors.hint,
      fontSize: 13,
      textAlign: "center",
      lineHeight: 20,
    },
    leaveBtn: {
      borderColor: "#E74C3C",
      borderWidth: 1,
      borderRadius: 10,
      paddingVertical: 12,
      alignItems: "center",
      marginTop: 8,
    },
    leaveBtnText: { color: "#E74C3C", fontWeight: "600" },
    modalOverlay: {
      flex: 1,
      backgroundColor: colors.scrim,
      justifyContent: "center",
      padding: 24,
    },
    modalBox: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 24,
      gap: 12,
    },
    modalTitle: { fontSize: 20, fontWeight: "bold", color: colors.ink, marginBottom: 4 },
    modalSubtext: { color: colors.caption, fontSize: 14, marginBottom: 4 },
    input: {
      borderWidth: 1,
      borderColor: colors.divider,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 16,
      color: colors.ink,
      backgroundColor: colors.paper,
    },
    codeInput: {
      textAlign: "center",
      fontSize: 20,
      fontWeight: "bold",
      letterSpacing: 3,
    },
    cancelBtn: { paddingVertical: 12, alignItems: "center" },
    cancelBtnText: { color: colors.hint, fontSize: 14 },
    questCard: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: colors.divider,
      padding: 16,
      marginBottom: 16,
      gap: 10,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.08,
      shadowRadius: 3,
      elevation: 3,
    },
    questTitle: { fontSize: 17, fontWeight: "700", color: colors.ink, textAlign: "center" },
    questMeta: { fontSize: 12, color: colors.caption, textAlign: "center" },
    questItemLabel: { fontSize: 13, color: colors.inkSoft, textAlign: "center" },
    questBarTrack: {
      height: 14,
      backgroundColor: colors.track,
      borderRadius: 7,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    questBarFill: {
      position: "absolute",
      left: 0,
      top: 0,
      bottom: 0,
      borderRadius: 6,
    },
    abandonBtn: {
      borderColor: "#E74C3C",
      borderWidth: 1,
      borderRadius: 8,
      paddingVertical: 10,
      alignItems: "center",
      marginTop: 4,
    },
    abandonBtnText: { color: "#E74C3C", fontWeight: "600", fontSize: 14 },
    questImage: {
      width: 180,
      height: 180,
      borderRadius: 8,
      marginBottom: 4,
      alignSelf: "center",
    },
    scrollPickerRow: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.paper,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.divider,
      padding: 12,
      gap: 12,
    },
    scrollPickerImage: { width: 56, height: 56, borderRadius: 6 },
    scrollPickerInfo: { flex: 1 },
    scrollPickerName: { fontSize: 15, fontWeight: "700", color: colors.ink },
    scrollPickerQuest: { fontSize: 12, color: "#9370DB", marginTop: 2 },
    scrollPickerQty: { fontSize: 11, color: colors.hint, marginTop: 2 },
  });
