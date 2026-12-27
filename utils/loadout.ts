import type { ImageSourcePropType } from "react-native";
import { BACKGROUND_COLORS, DEFAULT_BG } from "./backgroundColors";
import { resolvePetDisplayName } from "./petNaming";
import { resolveCharacterSetImage, resolveItemImage } from "./resolveItemImage";
import type { EquippedBuffRow } from "./statBonuses";

/** What the player has equipped, as the sprites and colors the screens draw. */

export interface EquippedRow extends EquippedBuffRow {
  id: string;
  pet_name?: string | null;
  last_pet_tap_date?: string | null;
  item?:
    | (EquippedBuffRow["item"] & {
        image_path?: string | null;
        type?: string | null;
        display_slot?: string | null;
        default_pet_name?: string | null;
      })
    | null;
}

export interface Loadout {
  equippedCharacterSet: ImageSourcePropType | null;
  equippedOverlays: ImageSourcePropType[];
  animalCompanion: ImageSourcePropType | null;
  animalInventoryId: string | null;
  petName: string | null;
  petTappedToday: boolean;
  wallItems: ImageSourcePropType[];
  floorItems: ImageSourcePropType[];
  handItems: ImageSourcePropType[];
  characterBgColors: { wall: string; floor: string };
}

const NO_ANIMAL = {
  animalCompanion: null,
  animalInventoryId: null,
  petName: null,
  petTappedToday: false,
};

export const EMPTY_LOADOUT: Loadout = {
  ...NO_ANIMAL,
  equippedCharacterSet: null,
  equippedOverlays: [],
  wallItems: [],
  floorItems: [],
  handItems: [],
  characterBgColors: DEFAULT_BG,
};

// Render order: body behind everything, head on top.
const SLOT_ORDER: Record<string, number> = {
  character_body: 0,
  character_neck: 1,
  character_hand: 2,
  character_shield: 3,
  character_head: 4,
};

// These replace the base sprite or the room behind it, so neither is an overlay.
const NOT_OVERLAYS = ["character_set", "character_background"];

const slotOf = (row: EquippedRow) => row.item?.display_slot ?? "";
const imageOf = (row: EquippedRow) => resolveItemImage(row.item?.image_path);
const layerOf = (row: EquippedRow) => SLOT_ORDER[slotOf(row)] ?? 0;

function isOverlay(row: EquippedRow): boolean {
  const slot = slotOf(row);
  // Unslotted equippables still render on the sprite.
  if (!slot) return row.item?.type === "equippable";
  return slot.startsWith("character_") && !NOT_OVERLAYS.includes(slot);
}

function animalLoadout(animal: EquippedRow | undefined, today: string) {
  if (!animal) return NO_ANIMAL;
  return {
    animalCompanion: imageOf(animal),
    animalInventoryId: animal.id,
    petName: resolvePetDisplayName(animal.pet_name, animal.item?.default_pet_name ?? "") || null,
    petTappedToday: animal.last_pet_tap_date === today,
  };
}

/** Works out what to draw from the equipped rows. `today` is `YYYY-MM-DD`. */
export function deriveLoadout(rows: EquippedRow[], today: string): Loadout {
  const inSlot = (slot: string) => rows.filter((row) => slotOf(row) === slot);
  const [characterSet] = inSlot("character_set");
  const [background] = inSlot("character_background");
  const [animal] = inSlot("animal");

  return {
    ...animalLoadout(animal, today),
    equippedCharacterSet: resolveCharacterSetImage(characterSet?.item?.image_path),
    equippedOverlays: rows
      .filter(isOverlay)
      .sort((a, b) => layerOf(a) - layerOf(b))
      .map(imageOf),
    wallItems: inSlot("wall").map(imageOf),
    floorItems: inSlot("floor").map(imageOf),
    handItems: inSlot("hand").map(imageOf),
    characterBgColors: BACKGROUND_COLORS[background?.item?.image_path ?? ""] ?? DEFAULT_BG,
  };
}
