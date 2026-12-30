import type { Palette } from "@/constants/Colors";
import { useTheme, useThemedStyles } from "@/components/useTheme";
import { supabase } from "@/utils/supabase";
import {
  SEASON_LABELS,
  classForFilter,
  maxStageByGroup,
  ownedStageKeys,
  prerequisiteGroups,
  sectionCharacterSets,
  sectionItems,
  type CharacterSetGroup,
  type CharacterSetSections,
  type ItemRow,
  type ItemSections,
  type MarketItem,
  type StageProgress,
} from "@/utils/market";
import { purchaseItem } from "@/utils/marketPurchase";
import { bonusCaption } from "@/utils/inventory";
import { genderFromCharacterPath } from "@/utils/playerIdentity";
import { getCurrentSeason } from "@/utils/seasons";
import ItemPicture from "@/components/ItemPicture";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  Dimensions,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

// Import for Icons (using FontAwesome for UI clarity, assuming it's available)
import FontAwesome from "@expo/vector-icons/FontAwesome";

// Assuming View and Text from Themed are used for potential theme support
import { Card, Screen, Text as ThemedText } from "@/components/Themed";
// Import Colors for UI consistency
import Colors from "@/constants/Colors";

// --- TYPES & CONSTANTS ---

const SEASON_DIALOGUE: Record<string, string> = {
  winter: "The cold has come, but the market fire burns bright. The winter collection awaits.",
  spring: "The thaw brings new wares from distant lands. Browse the spring collection.",
  summer: "The longest days bring the richest goods. See what the summer has brought.",
  autumn: "The harvest is in. Come, see what the season has brought to market.",
};

const STAT_LABELS: Record<string, string> = {
  health: "Max Health",
  energeia: "Bonus XP per Habit",
  currency: "Energeia Earned",
};

const bonusLabel = ({ stat, buff }: MarketItem["hiddenBonus"]) =>
  `+${buff} ${STAT_LABELS[stat] ?? stat}`;

// Get screen width to calculate responsive card size (for 2 columns with padding)
const screenWidth = Dimensions.get("window").width;
const cardPadding = 15; // Padding around the grid
const cardGap = 10; // Gap between cards
// Calculate card size for 2 columns: (Screen Width - Total Side Padding - Gap between cards) / 2
const cardSize = (screenWidth - cardPadding * 2 - cardGap) / 2;

// --- COMPONENTS ---

/** What the buy button says, and whether it can be pressed. */
const buyButtonState = (item: MarketItem, canAfford: boolean) => {
  if (item.isSubscriberOnly) return { label: "SUBSCRIBERS ONLY", enabled: false };
  if (item.isLocked) return { label: "LOCKED", enabled: false };
  if (!canAfford) return { label: "CANNOT AFFORD", enabled: false };
  return { label: "BUY", enabled: true };
};

/**
 * Renders the modal that pops up when an item is clicked, focused on buying.
 */
const MarketDetailsModal: React.FC<{
  isVisible: boolean;
  item: MarketItem | null;
  onClose: () => void;
  playerEnergeia: number;
  userId: string | null;
  onPurchaseSuccess: () => void;
  onOptimisticDeduct: (newBalance: number) => void;
}> = ({
  isVisible,
  item,
  onClose,
  playerEnergeia,
  userId,
  onPurchaseSuccess,
  onOptimisticDeduct,
}) => {
  const { colors } = useTheme();
  const modalStyles = useThemedStyles(makeModalStyles);
  if (!item) return null;

  const buyButton = buyButtonState(item, playerEnergeia >= item.price);

  const handleBuy = () => {
    if (item.isLocked) {
      alert("Locked: " + (item.lockedReason ?? "Complete prerequisites first."));
      return;
    }
    // No affordability re-check here: the balance this could be checked against
    // comes from the same render as the button, so it could only ever agree with the disabled state that already gated the tap. The balance is
    // re-read against the database below, where it can actually be wrong.

    const newBalance = playerEnergeia - item.price;
    const originalBalance = playerEnergeia;

    // Optimistic UI — update balance and dismiss immediately
    onOptimisticDeduct(newBalance);
    onClose();
    alert("Purchase Successful!");

    // All DB work runs in the background after the user already sees success
    purchaseItem(userId, item)
      .then(onPurchaseSuccess)
      .catch((err: any) => {
        // Revert the optimistic balance update and inform the user
        onOptimisticDeduct(originalBalance);
        alert("Purchase Failed: " + err.message);
      });
  };

  return (
    <Modal transparent={true} visible={isVisible} animationType="fade" onRequestClose={onClose}>
      {/* Background Dimmer/Overlay - Clicking this calls onClose */}
      <TouchableOpacity
        style={modalStyles.overlay}
        activeOpacity={1}
        onPress={onClose} // Close the modal when touching the background
      >
        {/* Modal Content - Stop propagation to prevent closing when pressing inside the card */}
        <Card style={modalStyles.modalView} onStartShouldSetResponder={() => true}>
          {/* Close Button */}
          <TouchableOpacity style={modalStyles.closeButton} onPress={onClose}>
            <FontAwesome name="times" size={24} color={Colors.light.tint} />
          </TouchableOpacity>

          {/* Top Currency Display (Player's Current Energeia) */}
          <View style={modalStyles.currencyDisplay}>
            <View style={modalStyles.currencyChip}>
              <FontAwesome name="flash" size={16} color="#FFC800" />
              <Text style={modalStyles.currencyText}>{playerEnergeia}</Text>
            </View>
          </View>

          {/* Item Image */}
          <ItemPicture item={item} style={modalStyles.itemImage} />

          {/* Item Name */}
          <ThemedText style={modalStyles.itemName}>{item.name}</ThemedText>

          {/* Flavor Text and Description */}
          <ThemedText style={modalStyles.itemFlavorText}>{item.flavorText}</ThemedText>
          <ThemedText style={modalStyles.itemDescription}>{item.description}</ThemedText>

          {item.hiddenBonus.buff > 0 && (
            <View style={modalStyles.hiddenBonusBox}>
              <ThemedText style={modalStyles.hiddenBonusText}>
                {bonusCaption(
                  item.type,
                  item.hiddenBonus.stat,
                  item.hiddenBonus.buff,
                  bonusLabel(item.hiddenBonus),
                  item.buffHours,
                )}
              </ThemedText>
            </View>
          )}

          {/* Lock reason banner */}
          {item.isLocked && item.lockedReason && (
            <View style={modalStyles.lockedBanner}>
              <FontAwesome name="lock" size={13} color="#C0392B" />
              <ThemedText style={modalStyles.lockedBannerText}>{item.lockedReason}</ThemedText>
            </View>
          )}

          {/* Action Button: BUY */}
          <TouchableOpacity
            style={[modalStyles.buyButton, !buyButton.enabled && modalStyles.disabledButton]}
            onPress={handleBuy}
            disabled={!buyButton.enabled}
          >
            <Text style={modalStyles.buyButtonText}>{buyButton.label}</Text>
            {/* Price Tag */}
            <View style={modalStyles.priceTag}>
              <FontAwesome name="flash" size={14} color={colors.goldInk} />
              <Text style={modalStyles.priceTagText}>{item.price}</Text>
            </View>
          </TouchableOpacity>
        </Card>
      </TouchableOpacity>
    </Modal>
  );
};

/**
 * Renders a single item card with its image, price, and lock status.
 */
const MarketItemCard: React.FC<{
  item: MarketItem;
  onPress: (item: MarketItem) => void;
}> = ({ item, onPress }) => {
  const { colors } = useTheme();
  const marketStyles = useThemedStyles(makeMarketStyles);
  // Backgrounds dim the whole card; everything else gets an icon laid over it.
  const isBackground = item.display_slot === "character_background";
  const isUnavailable = item.isLocked || item.isSubscriberOnly;

  return (
    <TouchableOpacity
      style={[
        marketStyles.itemCard,
        { width: cardSize, height: cardSize * 1.4 }, // Adjusted height for market
        (item.isLocked || (isBackground && isUnavailable)) && marketStyles.lockedCard,
      ]}
      onPress={() => onPress(item)} // Open modal on press
      activeOpacity={0.7}
      // Locked items can still be tapped so the modal shows the lock reason
    >
      <ItemPicture item={item} style={marketStyles.itemImage} swatchStyle={marketStyles.bgSwatch} />

      {/* Item Name */}
      <Text style={marketStyles.itemName}>{item.name}</Text>

      {/* Item Price */}
      <Card style={marketStyles.priceContainer}>
        {/* Energeia Icon - using FontAwesome flash icon */}
        <FontAwesome name="flash" size={12} color={colors.goldInk} />
        <ThemedText style={marketStyles.priceText}>{item.price}</ThemedText>
      </Card>

      {/* Subscriber badge */}
      {item.isSubscriberOnly && (
        <View style={marketStyles.subscriberBadge}>
          <FontAwesome name="star" size={9} color="#fff" />
          <Text style={marketStyles.subscriberBadgeText}>SUB</Text>
        </View>
      )}

      {isUnavailable && !isBackground && (
        <View style={marketStyles.lockOverlay}>
          <FontAwesome
            name={item.isSubscriberOnly ? "star" : "lock"}
            size={40}
            color="rgba(0,0,0,0.5)"
          />
        </View>
      )}
    </TouchableOpacity>
  );
};

/**
 * Horizontal row of stage cards for one character set group.
 * Stages are shown in purchase order with arrows between them.
 * Locked stages are dimmed but still tappable to show the lock reason.
 */
const CharacterSetGroupRow: React.FC<{
  group: CharacterSetGroup;
  onPress: (item: MarketItem) => void;
}> = ({ group, onPress }) => {
  const { colors } = useTheme();
  const marketStyles = useThemedStyles(makeMarketStyles);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      nestedScrollEnabled
      contentContainerStyle={marketStyles.charSetRow}
    >
      {group.items.map((item, index) => (
        <React.Fragment key={item.id}>
          {index > 0 && <Text style={marketStyles.stageArrow}>→</Text>}
          <TouchableOpacity
            style={[marketStyles.stageCard, item.isLocked && marketStyles.stageCardLocked]}
            onPress={() => onPress(item)}
            activeOpacity={0.75}
          >
            <Image
              source={item.imageSource}
              style={marketStyles.stageCardImage}
              resizeMode="contain"
            />
            <Text style={marketStyles.stageCardName} numberOfLines={2}>
              {item.name}
            </Text>
            {item.hiddenBonus.buff > 0 && (
              <Text style={marketStyles.stageCardBonus}>{bonusLabel(item.hiddenBonus)}</Text>
            )}
            <View style={marketStyles.stageCardPrice}>
              <FontAwesome
                name={item.isLocked ? "lock" : "flash"}
                size={11}
                color={item.isLocked ? colors.textSubtle : "#A06E00"}
              />
              <Text
                style={[
                  marketStyles.stageCardPriceText,
                  item.isLocked && marketStyles.stageCardPriceTextLocked,
                ]}
              >
                {item.price}
              </Text>
            </View>
          </TouchableOpacity>
        </React.Fragment>
      ))}
    </ScrollView>
  );
};

/** A titled block of character sets, then items. Renders nothing when both are empty. */
const MarketSection: React.FC<{
  title: string;
  groups?: CharacterSetGroup[];
  items?: MarketItem[];
  onSelectItem: (item: MarketItem) => void;
}> = ({ title, groups = [], items = [], onSelectItem }) => {
  const marketStyles = useThemedStyles(makeMarketStyles);
  if (groups.length === 0 && items.length === 0) return null;
  return (
    <>
      <View style={marketStyles.sectionHeader}>
        <Text style={marketStyles.sectionHeaderText}>{title}</Text>
      </View>
      {groups.map((group) => (
        <CharacterSetGroupRow key={group.setGroup} group={group} onPress={onSelectItem} />
      ))}
      {items.length > 0 && (
        <View style={marketStyles.itemGrid}>
          {items.map((item) => (
            <MarketItemCard key={item.id} item={item} onPress={onSelectItem} />
          ))}
        </View>
      )}
    </>
  );
};

/**
 * Renders the main item grid structure including the shop header.
 */
const MarketGrid: React.FC<{
  onSelectItem: (item: MarketItem) => void;
  stock: MarketStock;
  seasonLabel: string;
  seasonDialogue: string;
}> = ({ onSelectItem, stock: { items, sets }, seasonLabel, seasonDialogue }) => {
  const marketStyles = useThemedStyles(makeMarketStyles);
  return (
    <ScrollView style={marketStyles.gridContainer} contentContainerStyle={marketStyles.gridContent}>
      {/* Seasonal dialogue */}
      <View style={marketStyles.dialogueBox}>
        <Text style={marketStyles.dialogueText}>{seasonDialogue}</Text>
      </View>

      <MarketSection title={seasonLabel} items={items.seasonal} onSelectItem={onSelectItem} />
      <MarketSection
        title={`Character Sets — ${seasonLabel}`}
        groups={sets.seasonal}
        onSelectItem={onSelectItem}
      />
      <MarketSection title="General Store" items={items.regular} onSelectItem={onSelectItem} />
      {/* Base class character progression (monk / nun) */}
      <MarketSection title="Character Progression" groups={sets.base} onSelectItem={onSelectItem} />
      {/* Subscriber / out-of-season section */}
      <MarketSection
        title="Subscriber Exclusives"
        groups={sets.subscriber}
        items={items.subscriber}
        onSelectItem={onSelectItem}
      />

      <View style={{ height: 50 }} />
    </ScrollView>
  );
};

// --- DATA ---

interface MarketStock {
  items: ItemSections;
  sets: CharacterSetSections;
}

const EMPTY_STOCK: MarketStock = {
  items: { seasonal: [], regular: [], subscriber: [] },
  sets: { seasonal: [], base: [], subscriber: [] },
};

interface MarketProfile {
  energeia_currency: number;
  player_class: string | null;
  character_image_path: string | null;
  level: number | null;
}

const marketItemsQuery = () => supabase.from("items_master").select("*").eq("is_in_market", true);

/** Narrows an items query to what this player's class and gender can wear. */
const forPlayer = (query: ReturnType<typeof marketItemsQuery>, profile: MarketProfile) => {
  const cls = classForFilter(profile.player_class);
  const byClass = cls
    ? query.or(`required_class.is.null,required_class.eq.${cls}`)
    : query.is("required_class", null);
  const gender = genderFromCharacterPath(profile.character_image_path);
  return byClass.or(`gender.is.null,gender.eq.${gender}`);
};

async function fetchItemRows(profile: MarketProfile) {
  const { data: items, error } = await forPlayer(
    marketItemsQuery().or("display_slot.is.null,display_slot.neq.character_set"),
    profile,
  );
  if (error) throw error;

  const { data: characterSets } = await forPlayer(
    marketItemsQuery().eq("display_slot", "character_set").order("set_group").order("stage_order"),
    profile,
  );
  return {
    items: (items ?? []) as ItemRow[],
    characterSets: (characterSets ?? []) as ItemRow[],
  };
}

async function fetchStageProgress(
  userId: string,
  characterSets: ItemRow[],
): Promise<StageProgress> {
  const { data: owned } = await supabase
    .from("user_inventory")
    .select("item_master_id, item:item_master_id(set_group, stage_order)")
    .eq("user_id", userId);
  const ownedStages = ((owned ?? []) as any[]).map((row) => row.item);

  const groups = prerequisiteGroups(characterSets);
  const { data: prerequisiteStages } =
    groups.length > 0
      ? await supabase.from("items_master").select("set_group, stage_order").in("set_group", groups)
      : { data: [] };

  return {
    ownedKeys: ownedStageKeys(ownedStages),
    maxOwned: maxStageByGroup(ownedStages),
    prerequisiteMax: maxStageByGroup(prerequisiteStages ?? []),
  };
}

async function fetchStock(userId: string, profile: MarketProfile): Promise<MarketStock> {
  const { items, characterSets } = await fetchItemRows(profile);

  const { data: owned } = await supabase
    .from("user_inventory")
    .select("item_master_id")
    .eq("user_id", userId);
  const ownedIds = (owned ?? []).map((row) => row.item_master_id);

  const progress = await fetchStageProgress(userId, characterSets);
  const season = getCurrentSeason();
  return {
    items: sectionItems(items, { ownedIds, level: profile.level ?? 1 }, season),
    sets: sectionCharacterSets(characterSets, progress, season),
  };
}

// --- MAIN TAB SCREEN ---

export default function MarketScreen() {
  const marketStyles = useThemedStyles(makeMarketStyles);
  const [selectedItem, setSelectedItem] = useState<MarketItem | null>(null);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [playerEnergeia, setPlayerEnergeia] = useState(0);
  const [userId, setUserId] = useState<string | null>(null);
  const [stock, setStock] = useState<MarketStock>(EMPTY_STOCK);
  const currentSeason = getCurrentSeason();
  const seasonLabel = SEASON_LABELS[currentSeason];
  const seasonDialogue = SEASON_DIALOGUE[currentSeason];

  const handleSelectItem = (item: MarketItem) => {
    setSelectedItem(item);
    setIsModalVisible(true);
  };

  const handleCloseModal = () => {
    setIsModalVisible(false);
    setSelectedItem(null);
  };

  const fetchMarketData = useCallback(async (currentUserId: string) => {
    try {
      const { data: profile, error } = await supabase
        .from("profiles")
        .select("energeia_currency, player_class, character_image_path, level")
        .eq("id", currentUserId)
        .single();
      if (error) throw error;

      setPlayerEnergeia(profile.energeia_currency);
      setStock(await fetchStock(currentUserId, profile));
    } catch (e: any) {
      console.error("Error loading market:", e.message);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      const loadData = async () => {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session?.user) {
          const id = session.user.id;
          setUserId(id);
          fetchMarketData(id);
        }
      };
      loadData();
    }, [fetchMarketData]),
  );

  return (
    <Screen style={marketStyles.container}>
      {/* 1. Static Shop Header Image */}
      <View style={marketStyles.headerImageContainer}>
        <Image
          source={require("../../../assets/sprites/ui-elements/grand finale/fin_store.png")}
          style={marketStyles.headerImage}
          resizeMode="cover"
        />
        <View style={marketStyles.currencyOverlay}>
          <View style={marketStyles.currencyChip}>
            <FontAwesome name="flash" size={16} color="#FFC800" />
            <Text style={marketStyles.currencyTextOverlay}>{playerEnergeia}</Text>
          </View>
        </View>
      </View>

      {/* 2. Item Grid */}
      <MarketGrid
        onSelectItem={handleSelectItem}
        stock={stock}
        seasonLabel={seasonLabel}
        seasonDialogue={seasonDialogue}
      />

      <MarketDetailsModal
        isVisible={isModalVisible}
        item={selectedItem}
        onClose={handleCloseModal}
        playerEnergeia={playerEnergeia}
        userId={userId}
        onPurchaseSuccess={() => {
          if (userId) fetchMarketData(userId);
        }}
        onOptimisticDeduct={(nb) => setPlayerEnergeia(nb)}
      />
    </Screen>
  );
}

// --- STYLES ---

const makeMarketStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    // --- Header Image ---
    headerImageContainer: {
      width: "100%",
      height: Math.round(screenWidth * (1024 / 1536)),
      position: "relative",
      borderBottomWidth: 3,
      borderBottomColor: "#5D4037",
    },
    headerImage: {
      width: "100%",
      height: "100%",
      resizeMode: "contain",
    },
    // --- Currency Overlay ---
    currencyOverlay: {
      position: "absolute",
      top: 15,
      right: 15,
      zIndex: 10,
      flexDirection: "row",
    },
    currencyChip: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: "rgba(255, 255, 255, 0.9)",
      borderRadius: 999,
      paddingVertical: 5,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: "#FFC800",
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.2,
      shadowRadius: 2,
    },
    currencyTextOverlay: {
      marginLeft: 4,
      fontWeight: "bold",
      color: colors.ink,
      fontSize: 16,
    },
    // --- Dialogue/Title ---
    dialogueBox: {
      padding: 15,
      backgroundColor: "#FBE8B5", // Light parchment color
      borderBottomWidth: 1,
      borderBottomColor: "#FBD28B",
      alignItems: "center",
    },
    dialogueText: {
      fontSize: 16,
      color: "#5D4037", // Dark text
      fontStyle: "italic",
      textAlign: "center",
    },
    // --- Item Grid Styles ---
    gridContainer: {
      flex: 1,
      // Removed paddingHorizontal from here
      backgroundColor: "transparent",
    },
    gridContent: {
      // Removed flexDirection: "row" and flexWrap: "wrap" to allow vertical stacking of sections
      paddingTop: 0,
    },
    itemGrid: {
      // <-- NEW style block for wrapping the cards
      flexDirection: "row", // Enable horizontal layout
      flexWrap: "wrap", // Enable wrapping
      justifyContent: "space-between", // Space out the two columns
      paddingHorizontal: cardPadding, // Apply side padding here
      paddingTop: 20,
      rowGap: cardGap * 2, // Vertical spacing between rows
    },
    // --- Item Card Styles ---
    itemCard: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: colors.divider,
      alignItems: "center",
      justifyContent: "space-between",
      paddingTop: 10,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.1,
      shadowRadius: 3,
      elevation: 3,
      position: "relative",
    },
    lockedCard: {
      opacity: 0.6, // Dim the card if locked
      borderColor: "#E74C3C", // Red border for locked
    },
    lockOverlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: "rgba(255, 255, 255, 0.4)",
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
    },
    itemImage: {
      width: "70%",
      height: "55%",
      marginBottom: 5,
    },
    bgSwatch: {
      width: "60%",
      height: "42%",
      marginBottom: 5,
    },
    itemName: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.ink,
      textAlign: "center",
      height: 30, // Fixed height for two lines of text
      overflow: "hidden",
    },
    priceContainer: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "#FBE8B5",
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: 999,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: "#FBD28B",
    },
    priceText: {
      fontSize: 15,
      fontWeight: "bold",
      color: "#A06E00",
      marginLeft: 5,
    },
    sectionHeader: {
      paddingHorizontal: cardPadding,
      paddingTop: 20,
      paddingBottom: 8,
      borderBottomWidth: 1,
      borderBottomColor: colors.divider,
    },
    sectionHeaderText: {
      fontSize: 16,
      fontWeight: "700",
      color: "#5D4037",
      textTransform: "uppercase",
      letterSpacing: 1,
    },
    // ── Character set group row ──────────────────────────────────────────────
    charSetRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: cardPadding,
      paddingVertical: 12,
      gap: 4,
    },
    stageArrow: {
      fontSize: 18,
      color: "#B0895A",
      marginHorizontal: 2,
    },
    stageCard: {
      width: 112,
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: colors.divider,
      alignItems: "center",
      paddingTop: 8,
      paddingBottom: 6,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.08,
      shadowRadius: 2,
      elevation: 2,
    },
    stageCardLocked: {
      opacity: 0.55,
      borderColor: colors.borderStrong,
    },
    stageCardImage: {
      width: 80,
      height: 80,
      marginBottom: 4,
    },
    stageCardName: {
      fontSize: 11,
      fontWeight: "600",
      color: colors.ink,
      textAlign: "center",
      paddingHorizontal: 4,
      height: 30,
    },
    stageCardBonus: {
      fontSize: 10,
      color: "#5a8a3c",
      fontWeight: "600",
      textAlign: "center",
      marginBottom: 4,
    },
    stageCardPrice: {
      flexDirection: "row",
      alignItems: "center",
      gap: 3,
      marginTop: 2,
    },
    stageCardPriceText: {
      fontSize: 12,
      fontWeight: "bold",
      color: "#A06E00",
    },
    stageCardPriceTextLocked: {
      color: colors.textSubtle,
    },
    subscriberBadge: {
      position: "absolute",
      top: 6,
      right: 6,
      backgroundColor: "#9B59B6",
      borderRadius: 4,
      paddingHorizontal: 5,
      paddingVertical: 2,
      flexDirection: "row",
      alignItems: "center",
      gap: 3,
      zIndex: 10,
    },
    subscriberBadgeText: {
      color: "#fff",
      fontSize: 9,
      fontWeight: "bold",
    },
  });

// --- MODAL STYLES ---

const makeModalStyles = (colors: Palette) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: "rgba(0, 0, 0, 0.65)",
    },
    modalView: {
      width: Math.min(screenWidth * 0.85, 340),
      backgroundColor: colors.surface,
      borderRadius: 15,
      padding: 22,
      alignItems: "center",
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 5,
      elevation: 10,
      position: "relative",
    },
    closeButton: {
      position: "absolute",
      top: 10,
      left: 10,
      zIndex: 1,
      padding: 10,
    },
    currencyDisplay: {
      position: "absolute",
      top: 10,
      right: 10,
      zIndex: 1,
    },
    currencyChip: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.surface,
      borderRadius: 999,
      paddingVertical: 5,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: colors.divider,
    },
    currencyText: {
      fontWeight: "600",
      color: colors.ink,
      fontSize: 16,
      marginLeft: 4,
    },
    itemImage: {
      width: 100,
      height: 100,
      marginTop: 15,
      marginBottom: 15,
    },
    itemName: {
      fontSize: Math.min(20, screenWidth * 0.05),
      fontWeight: "bold",
      marginBottom: 5,
      color: colors.ink,
      textAlign: "center",
    },
    itemFlavorText: {
      fontSize: Math.min(13, screenWidth * 0.033),
      color: Colors.light.tint,
      fontStyle: "italic",
      textAlign: "center",
      marginBottom: 8,
    },
    itemDescription: {
      fontSize: Math.min(14, screenWidth * 0.035),
      color: colors.ink,
      textAlign: "center",
      fontWeight: "500",
      marginBottom: 10,
      paddingHorizontal: 6,
    },
    hiddenBonusBox: {
      marginBottom: 10,
    },
    hiddenBonusText: {
      fontSize: 13,
      fontWeight: "600",
      color: "#5a8a3c",
      textAlign: "center",
    },
    // --- BUY Button Specifics ---
    buyButton: {
      backgroundColor: Colors.light.tint,
      paddingVertical: 14,
      paddingHorizontal: 16,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
      width: "100%",
      marginTop: 15,
      flexDirection: "row",
      gap: 10,
      overflow: "hidden",
    },
    disabledButton: {
      backgroundColor: "#E74C3C",
      opacity: 0.8,
    },
    buyButtonText: {
      color: "white",
      fontSize: 15,
      fontWeight: "bold",
      flexShrink: 1,
    },
    priceTag: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: "rgba(0,0,0,0.20)",
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
      flexShrink: 0,
    },
    priceTagText: {
      color: "white",
      fontSize: 14,
      fontWeight: "bold",
      marginLeft: 4,
    },
    lockedBanner: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: "#FDECEA",
      borderRadius: 8,
      padding: 8,
      marginBottom: 4,
      gap: 6,
      width: "100%",
    },
    lockedBannerText: {
      fontSize: 12,
      color: "#C0392B",
      flex: 1,
    },
  });
