import type { Palette } from "@/constants/Colors";
import { useThemedStyles } from "@/components/useTheme";
import CharacterStats from "@/components/CharacterStats";
import { Card, Screen, Text as ThemedText } from "@/components/Themed";
import { supabase } from "@/utils/supabase";
import { useSeason } from "@/contexts/SeasonContext";
import { resolveCharacterImage } from "@/utils/resolveCharacterImage";
import { resolveItemImage, resolveCharacterSetImage } from "@/utils/resolveItemImage";
import {
  bonusCaption,
  consumableEffect,
  groupInventory,
  isWearable,
  itemsToSwapOut,
  sortForWearer,
  type InventoryMasterRow,
  type InventoryRow,
  type Item,
} from "@/utils/inventory";
import { resetCharacter } from "@/utils/classReset";
import { spendItem } from "@/utils/spendItem";
import { consumeBuffItem } from "@/utils/consumeBuffItem";
import { energeiaForLevel } from "@/utils/leveling";
import { wearerFromProfile, wearerTitle } from "@/utils/playerIdentity";
import ItemPicture from "@/components/ItemPicture";
import { useProfile } from "@/contexts/ProfileContext";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  ImageSourcePropType,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

const STAT_LABELS: Record<string, string> = {
  health: "Max Health",
  energeia: "Bonus XP per Habit",
  currency: "Energeia Earned",
};

// Get screen width to calculate responsive card size
const screenWidth = Dimensions.get("window").width;
const cardSize = (screenWidth - 20 * 3) / 2; // 20px padding on left, right, and between cards

// --- UTILITIES (CLEANED UP) ---

// Pre-resolve the image assets at compile time (require() calls must be static)
const ResolvedImageSourceMap: { [key: string]: ImageSourcePropType } = {
  "2ea753aa-484b-428a-abe2-e630007aee20": require("../../assets/sprites/animals/baby-bear.webp"),
  "8c86d9f2-1db2-4e11-bd21-156076c23a9f": require("../../assets/sprites/icons/theotokos-icon.png"),
  "9cca09c7-ba18-49b9-93cb-b4dce413159f": require("../../assets/sprites/items/sword.png"),
  "2301f7f7-c2fc-4a20-be2a-6b6c843de4b9": require("../../assets/sprites/items/warrior-helmet.png"),
  "b4fd6529-39cd-48f9-9baa-111f4487d9a4": require("../../assets/sprites/items/great-schema-robes.png"),
  "c3a1450e-46f3-4a88-8b1e-8d31f2086f80": require("../../assets/sprites/items/shield.png"),
  "0f2bdb9b-d838-4108-bf43-d93b2a07d0ed": require("../../assets/sprites/items/relic-skull.png"),
  "9b04e0c5-14fc-44d7-b72c-5ed9abb4c276": require("../../assets/sprites/items/chotki.png"),
  "63537178-f4ff-4bcd-8572-fd71244c6a24": require("../../assets/sprites/items/candle.png"),
  "fd803603-2861-47a9-91d7-260a108945fa": require("../../assets/sprites/items/philokalia.png"),
  "4390acf4-8880-4647-a540-4920f5114644": require("../../assets/sprites/quests/quest-scroll-temp.jpg"),
};

const imageForItem = (master: InventoryMasterRow): ImageSourcePropType => {
  const bundled = ResolvedImageSourceMap[master.id];
  if (bundled) return bundled;
  const characterSet =
    master.display_slot === "character_set" ? resolveCharacterSetImage(master.image_path) : null;
  return characterSet ?? resolveItemImage(master.image_path);
};

// --- COMPONENTS (UPDATED WITH PROPS) ---

/**
 * Renders the modal that pops up when an item is clicked.
 * NOW receives live handlers and item data.
 */
const ItemDetailsModal: React.FC<{
  isVisible: boolean;
  item: Item | null;
  onClose: () => void;
  playerEnergeia: number;
  handleSell: (item: Item) => Promise<void>; // New prop
  handleUseEquip: (item: Item) => Promise<void>; // New prop
}> = ({ isVisible, item, onClose, playerEnergeia, handleSell, handleUseEquip }) => {
  const modalStyles = useThemedStyles(makeModalStyles);
  if (!item) return null;

  // Use the handlers passed from the parent
  const handleUseEquipClick = () => handleUseEquip(item);
  const handleSellClick = () => handleSell(item);

  // Determine button text and prices
  const equipText = item.is_equipped ? "Unequip" : "Equip";
  const useEquipText = item.type === "consumable" ? "Use" : equipText;
  const sellPrice = Math.floor(item.energeiaNumber / 2);

  return (
    <Modal transparent={true} visible={isVisible} animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={modalStyles.overlay} activeOpacity={1} onPress={onClose}>
        <Card style={modalStyles.modalView} onStartShouldSetResponder={() => true}>
          {/* Top Currency Display (Energeia) */}
          <View style={modalStyles.currencyDisplay}>
            <View style={modalStyles.currencyChip}>
              <View style={modalStyles.coinIcon} />
              <Text style={modalStyles.currencyText}>{playerEnergeia}</Text>
            </View>
          </View>

          {/* Item Image */}
          <ItemPicture item={item} style={modalStyles.itemImage} />

          {/* Item Name & Equipped Status */}
          <ThemedText style={modalStyles.itemName}>
            {item.name}
            {item.is_equipped && (
              <Text style={{ fontSize: 14, color: "#2ECC71" }}> (EQUIPPED)</Text>
            )}
          </ThemedText>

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
                  `+${item.hiddenBonus.buff} ${STAT_LABELS[item.hiddenBonus.stat] ?? item.hiddenBonus.stat}`,
                  item.buffHours,
                )}
              </ThemedText>
            </View>
          )}

          {/* Action Buttons */}
          <View style={modalStyles.buttonRow}>
            {/* Use/Equip Button */}
            <TouchableOpacity
              style={[
                modalStyles.actionButton,
                modalStyles.useEquipButton,
                item.isLocked && { backgroundColor: "#A0A0A0" }, // Dim if locked
              ]}
              onPress={handleUseEquipClick}
              disabled={item.isLocked}
            >
              <Text style={modalStyles.buttonText}>{useEquipText}</Text>
            </TouchableOpacity>

            {/* Sell Button */}
            <TouchableOpacity
              style={[modalStyles.actionButton, modalStyles.sellButton]}
              onPress={handleSellClick}
            >
              <Text style={modalStyles.buttonText}>Sell</Text>
              {/* Energeia Icon and Sell Price */}
              <View style={modalStyles.sellPriceContainer}>
                <View style={modalStyles.coinIconSmall} />
                <Text style={modalStyles.sellPriceText}>{sellPrice}</Text>
              </View>
            </TouchableOpacity>
          </View>
        </Card>
      </TouchableOpacity>
    </Modal>
  );
};

/**
 * Renders a single item card with its image, price, and lock status.
 */
const ItemCard: React.FC<{ item: Item; onPress: (item: Item) => void }> = ({ item, onPress }) => {
  const styles = useThemedStyles(makeStyles);
  return (
    <TouchableOpacity
      style={[
        styles.itemCard,
        { width: cardSize, height: cardSize * 1.5 },
        item.is_equipped && styles.equippedBorder,
        !item.isUsable && styles.unusableCard,
      ]}
      onPress={() => onPress(item)}
    >
      <ItemPicture item={item} style={styles.itemImage} />

      {/* 🌟 NEW: Stack Quantity Badge */}
      {item.quantity > 1 && (
        <View style={styles.stackBadge}>
          <Text style={styles.stackText}>{item.quantity}x</Text>
        </View>
      )}

      <Card style={styles.priceContainer}>
        <View style={styles.coinIcon} />
        <ThemedText style={styles.priceText}>{item.energeiaNumber}</ThemedText>
      </Card>
    </TouchableOpacity>
  );
};

const INVENTORY_SECTIONS: { key: string; label: string }[] = [
  { key: "consumable", label: "Consumables" },
  { key: "gear", label: "Gear & Equipment" },
  { key: "quest", label: "Quests" },
  { key: "room", label: "Room" },
];

const getItemSection = (item: Item): string => {
  if (item.is_quest_reward || item.image_path === "help-wanted-scroll") return "quest";
  if (item.type === "consumable") return "consumable";
  const slot = item.display_slot ?? "";
  if (slot === "character_background" || slot === "wall" || slot === "floor" || slot === "hand")
    return "room";
  return "gear";
};

const ItemGrid: React.FC<{
  onSelectItem: (item: Item) => void;
  inventory: Item[];
  playerEnergeia: number;
}> = ({ onSelectItem, inventory, playerEnergeia }) => {
  const styles = useThemedStyles(makeStyles);
  const sections = INVENTORY_SECTIONS.map((s) => ({
    ...s,
    items: inventory.filter((i) => getItemSection(i) === s.key),
  })).filter((s) => s.items.length > 0);

  return (
    <ScrollView style={styles.gridContainer} contentContainerStyle={styles.gridContent}>
      {/* Currency chip */}
      <View style={styles.currencyRow}>
        <View style={styles.currencyChip}>
          <View style={styles.coinIcon} />
          <Text style={styles.currencyText}>{playerEnergeia}</Text>
        </View>
      </View>

      {inventory.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyStateText}>Nothing to see here!</Text>
          <Text style={styles.emptyStateSubtext}>Try going to town and visiting the Market!</Text>
        </View>
      ) : (
        sections.map((section) => (
          <View key={section.key}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionHeaderText}>{section.label}</Text>
            </View>
            <View style={styles.itemGridWrap}>
              {section.items.map((item) => (
                <ItemCard key={item.id} item={item} onPress={onSelectItem} />
              ))}
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
};

// --- MAIN TAB SCREEN (UPDATED) ---

export default function ItemsTabScreen() {
  const styles = useThemedStyles(makeStyles);
  const { seasonBackground } = useSeason();
  const router = useRouter();
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [isModalVisible, setIsModalVisible] = useState(false);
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
  const [inventory, setInventory] = useState<Item[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // --- FETCH INVENTORY (LIVE QUERY IMPLEMENTED) ---
  const fetchInventory = useCallback(async (currentUserId: string) => {
    try {
      const { data, error } = await supabase
        .from("user_inventory")
        .select(
          `
        id,                 
        is_equipped,        
        is_locked,
        item:item_master_id ( 
            id,
            name,
            flavor_text,
            description,
            base_energeia_cost,
            type,
            image_path,
            display_slot,
            is_quest_reward,
            hidden_stat_type,
            hidden_buff_value,
            buff_hours,
            required_class,
            gender
        )
      `,
        )
        .eq("user_id", currentUserId);

      if (error) throw error;

      // Store raw items; usability + sort is derived from the live profile
      // in a useMemo so it stays correct even if the profile loads after this fetch.
      setInventory(groupInventory(data as unknown as InventoryRow[], imageForItem));
    } catch (e: any) {
      console.error("Inventory Fetch Error:", e.message);
    }
  }, []);

  // Derive usability + sort from the live profile so the list stays correct
  // regardless of whether the profile loaded before or after the fetch.
  const playerClass = profile?.player_class;
  const characterPath = profile?.character_image_path;
  const wearer = useMemo(
    () => wearerFromProfile({ player_class: playerClass, character_image_path: characterPath }),
    [playerClass, characterPath],
  );
  const sortedInventory = useMemo(() => sortForWearer(inventory, wearer), [inventory, wearer]);

  // --- AUTH & REFRESH (KEPT) ---
  useEffect(() => {
    const setup = async () => {
      setLoading(true);
      const {
        data: { session },
      } = await supabase.auth.getSession();
      // With no session the root layout sends the user to login.
      if (session?.user) setUserId(session.user.id);
      setLoading(false);
    };
    setup();
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (userId) {
        refreshProfile();
        fetchInventory(userId);
      }
      return () => {};
    }, [userId, refreshProfile, fetchInventory]),
  );

  // --- HANDLERS (KEPT, BUT NOW PASSED AS PROPS) ---
  const handleSelectItem = (item: Item) => {
    setSelectedItem(item);
    setIsModalVisible(true);
  };

  const handleCloseModal = () => {
    setIsModalVisible(false);
    setSelectedItem(null);
  };

  /** Reloads what a finished change touched. The change itself is already saved. */
  const showChange = async (currentUserId: string) => {
    try {
      await refreshProfile();
      await fetchInventory(currentUserId);
    } catch (e: any) {
      console.error("Refresh Error:", e.message);
      Alert.alert("Could Not Refresh", "Your change was saved, but this page may be out of date.");
    }
    handleCloseModal();
  };

  const handleSell = async (item: Item) => {
    if (!userId || !profile) return;
    if (item.is_equipped) {
      Alert.alert("Cannot Sell", "Unequip this item before selling it.");
      return;
    }
    try {
      const sellPrice = Math.floor(item.energeiaNumber / 2);

      const removed = await spendItem(userId, item.id, {
        energeia_currency: profile.energeia_currency + sellPrice,
      });
      if (!removed) {
        Alert.alert("Sold", `You were paid, but ${item.name} could not be removed from your bag.`);
      }
      console.log(`${item.name} sold for ${sellPrice} Energeia.`);
    } catch (e: any) {
      console.error("Sell Item Error:", e.message);
      Alert.alert("Not Sold", `Something went wrong. You still have ${item.name}.`);
      return;
    }
    await showChange(userId);
  };

  /** Puts an item on, or takes it off. Returns false if this player may not wear it. */
  const toggleEquipped = async (item: Item): Promise<boolean> => {
    const equipping = !item.is_equipped;

    if (equipping && !isWearable(item, wearer)) {
      const title = wearerTitle(item.requiredClass, item.requiredGender);
      Alert.alert("Can't Equip", `Only a ${title} can equip this item.`);
      return false;
    }

    // Unequip any other item in the same slot before equipping this one.
    const swapOut = equipping ? itemsToSwapOut(item, inventory) : [];
    if (swapOut.length > 0) {
      await supabase
        .from("user_inventory")
        .update({ is_equipped: false })
        .in(
          "id",
          swapOut.map((i) => i.id),
        );
    }

    // No max_health arithmetic here. It used to be adjusted by hand on both
    // sides of the swap, which meant every new path that changed what was
    // equipped had to remember to do the same and one of them did not.
    // refreshProfile() after this now derives it from the equipped set instead.
    await supabase.from("user_inventory").update({ is_equipped: equipping }).eq("id", item.id);
    return true;
  };

  const performReset = async (item: Item) => {
    if (!userId) return;
    try {
      await resetCharacter(userId, item.id);
      router.replace("/onboarding");
    } catch (e: any) {
      console.error("Class reset error:", e.message);
      Alert.alert("Error", "Something went wrong. Please try again.");
    }
  };

  const confirmResetAgain = (item: Item) =>
    Alert.alert(
      "Final Warning",
      "There is no going back. Your level, gold, and class will be permanently erased.\n\nAre you absolutely certain?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Yes, Reset Everything",
          style: "destructive",
          onPress: () => performReset(item),
        },
      ],
    );

  const confirmReset = (item: Item) =>
    Alert.alert(
      "Warning — This Cannot Be Undone",
      "Using this scroll will:\n\n• Reset your level to 1\n• Wipe all your Energeia gold\n• Unequip all class-exclusive gear\n• Clear your class — you must choose a new one\n\nPets, room items, and seasonal stories will remain.\n\nThis action is permanent and cannot be reversed.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "I Understand", style: "destructive", onPress: () => confirmResetAgain(item) },
      ],
    );

  /**
   * A buff item goes through the server in one call. If that call fails, the change
   * may still have landed, so this does not say whether it did. The bag is reloaded
   * after it either way.
   */
  const spendBuffItem = async (item: Item) => {
    try {
      await consumeBuffItem(item.id);
    } catch (e: any) {
      console.error("Buff Use Error:", e.message);
      Alert.alert(
        "Check Your Bag",
        `We could not confirm that ${item.name} was used. Your bag has been refreshed.`,
      );
    }
  };

  const consume = async (item: Item) => {
    if (item.buffHours !== null) return spendBuffItem(item);
    const effect = profile && consumableEffect(item.hiddenBonus, profile);
    if (!effect || !userId) return;
    if (!(await spendItem(userId, item.id, effect))) {
      Alert.alert("Used", `${item.name} worked, but could not be removed from your bag.`);
    }
  };

  const handleUseEquip = async (item: Item) => {
    if (!userId || !profile) return;

    if (item.type === "consumable" && item.image_path === "scroll-of-undoing") {
      handleCloseModal();
      confirmReset(item);
      return;
    }

    try {
      if (item.type === "equippable" && !(await toggleEquipped(item))) return;
      if (item.type === "consumable") await consume(item);
    } catch (e: any) {
      console.error("Use/Equip Item Error:", e.message);
      Alert.alert("Could Not Use Item", `Something went wrong. You still have ${item.name}.`);
      return;
    }
    await showChange(userId);
  };

  if (loading || !profile) {
    return (
      <Screen style={styles.container}>
        <ActivityIndicator size="large" color="#0000ff" style={styles.loading} />
        <ThemedText style={styles.text}>Loading Inventory...</ThemedText>
      </Screen>
    );
  }

  return (
    <Screen style={styles.container}>
      {/* 1. Character Stats Header (Using live profile data) */}
      <CharacterStats
        backgroundImageSource={seasonBackground}
        characterImageSource={resolveCharacterImage(profile.character_image_path)}
        equippedCharacterSet={equippedCharacterSet}
        currentHealth={profile.current_health}
        maxHealth={profile.max_health}
        currentEnergy={profile.current_energeia}
        maxEnergy={energeiaForLevel(profile.level)}
        level={profile.level}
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

      {/* 2. Item Grid (Passing live inventory and currency) */}
      <ItemGrid
        onSelectItem={handleSelectItem}
        inventory={sortedInventory}
        playerEnergeia={profile.energeia_currency}
      />

      {/* 3. Item Details Modal (Passing live item and live handlers) */}
      <ItemDetailsModal
        isVisible={isModalVisible}
        item={selectedItem}
        onClose={handleCloseModal}
        playerEnergeia={profile.energeia_currency}
        handleSell={handleSell}
        handleUseEquip={handleUseEquip}
      />
    </Screen>
  );
}

// --- STYLES (ADDED equippedBorder) ---
const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    // ADDED: Style for equipped items
    equippedBorder: {
      borderColor: "#2ECC71",
      borderWidth: 3,
      elevation: 4,
      shadowColor: "#2ECC71",
      shadowOpacity: 0.8,
    },
    unusableCard: {
      opacity: 0.35,
    },
    gridContainer: {
      flex: 1,
      paddingHorizontal: 10,
      backgroundColor: "transparent",
    },
    gridContent: {
      paddingBottom: 20,
    },
    sectionHeader: {
      marginHorizontal: 10,
      marginTop: 18,
      marginBottom: 10,
      borderBottomWidth: 1,
      borderBottomColor: colors.divider,
      paddingBottom: 6,
    },
    sectionHeaderText: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.caption,
      textTransform: "uppercase",
      letterSpacing: 1.2,
    },
    itemGridWrap: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      marginHorizontal: 10,
    },
    currencyRow: {
      flexDirection: "row",
      justifyContent: "flex-end",
      marginTop: 12,
      marginBottom: 15,
      marginRight: 10,
    },
    currencyChip: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.surface,
      borderRadius: 999,
      paddingVertical: 5,
      paddingHorizontal: 12,
      marginLeft: 8,
      borderWidth: 1,
      borderColor: colors.divider,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.1,
      shadowRadius: 1,
      elevation: 2,
    },
    currencyText: {
      marginLeft: 4,
      fontWeight: "600",
      color: colors.ink,
      fontSize: 14,
    },
    itemCard: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.divider,
      marginBottom: 20,
      alignItems: "center",
      justifyContent: "space-between",
      paddingTop: 15,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 2,
      elevation: 2,
    },
    itemImage: {
      width: "70%",
      height: "60%",
      marginBottom: 5,
    },
    priceContainer: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.goldSoft,
      paddingHorizontal: 15,
      paddingVertical: 4,
      borderRadius: 999,
      marginBottom: 15,
      borderWidth: 1,
      borderColor: colors.goldSoftBorder,
    },
    coinIcon: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: "#FFC800",
      marginRight: 5,
    },
    priceText: {
      fontSize: 14,
      fontWeight: "bold",
      color: colors.goldInk,
    },
    lockIconContainer: {
      position: "absolute",
      top: 5,
      right: 5,
      backgroundColor: colors.surface,
      borderRadius: 10,
      padding: 3,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    lockIcon: {
      fontSize: 14,
    },
    loading: {
      marginTop: 50,
    },
    text: {
      marginTop: 10,
      fontSize: 16,
      textAlign: "center",
      color: colors.textMuted,
    },
    emptyState: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 30,
      paddingTop: 60,
    },
    emptyStateText: {
      fontSize: 18,
      fontWeight: "600",
      color: colors.inkSoft,
      textAlign: "center",
      marginBottom: 8,
    },
    emptyStateSubtext: {
      fontSize: 14,
      color: colors.textSubtle,
      textAlign: "center",
    },
    stackBadge: {
      position: "absolute",
      top: 5,
      right: 5,
      backgroundColor: colors.scrim,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 10,
    },
    stackText: {
      color: "#FFFFFF",
      fontSize: 12,
      fontWeight: "bold",
    },
  });

// --- MODAL STYLES (KEPT) ---
const makeModalStyles = (colors: Palette) =>
  StyleSheet.create({
    // ... (all modal styles are the same as before)
    overlay: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: "rgba(0, 0, 0, 0.65)",
    },
    modalView: {
      width: "85%",
      backgroundColor: colors.surface,
      borderRadius: 15,
      padding: 20,
      alignItems: "center",
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 4,
      elevation: 5,
      position: "relative",
    },
    currencyDisplay: {
      position: "absolute",
      top: 15,
      right: 15,
      flexDirection: "row",
      gap: 8,
    },
    currencyChip: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.surface,
      borderRadius: 999,
      paddingVertical: 5,
      paddingHorizontal: 10,
      borderWidth: 1,
      borderColor: colors.divider,
    },
    coinIcon: {
      width: 12,
      height: 12,
      borderRadius: 6,
      backgroundColor: "#FFC800",
      marginRight: 4,
    },
    currencyText: {
      fontWeight: "600",
      color: colors.ink,
      fontSize: 16,
    },
    itemImage: {
      width: 100,
      height: 100,
      marginTop: 20,
      marginBottom: 15,
    },
    itemName: {
      fontSize: 22,
      fontWeight: "bold",
      marginBottom: 10,
      color: colors.ink,
      textAlign: "center",
    },
    itemFlavorText: {
      fontSize: 14,
      color: colors.textMuted,
      textAlign: "center",
      marginBottom: 8,
      paddingHorizontal: 10,
    },
    itemDescription: {
      fontSize: 14,
      color: colors.ink,
      textAlign: "center",
      fontWeight: "500",
      marginBottom: 15,
      paddingHorizontal: 10,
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
    buttonRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      width: "100%",
      paddingHorizontal: 10,
      marginTop: 20,
    },
    actionButton: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
      marginHorizontal: 5,
      minHeight: 50,
    },
    useEquipButton: {
      backgroundColor: "#8E44AD",
    },
    sellButton: {
      backgroundColor: "#2ECC71",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
    },
    buttonText: {
      color: "white",
      fontSize: 16,
      fontWeight: "bold",
    },
    sellPriceContainer: {
      flexDirection: "row",
      alignItems: "center",
      marginLeft: 8,
    },
    coinIconSmall: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: "#FFC800",
      marginRight: 3,
    },
    sellPriceText: {
      color: "white",
      fontSize: 16,
      fontWeight: "bold",
    },
  });
