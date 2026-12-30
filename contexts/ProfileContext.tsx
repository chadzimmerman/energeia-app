import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { supabase } from "@/utils/supabase";
import { EMPTY_LOADOUT, deriveLoadout, type EquippedRow, type Loadout } from "@/utils/loadout";
import { loadProfile, syncMaxHealth, unequipMismatched, type Profile } from "@/utils/profileSync";

export type { Profile } from "@/utils/profileSync";

interface ProfileContextValue extends Loadout {
  profile: Profile | null;
  refreshProfile: () => Promise<void>;
  handlePetTap: () => Promise<void>;
}

/** Today in UTC, matching the date columns the pet tap writes. */
const todayUtc = () => new Date().toISOString().split("T")[0];

const ProfileContext = createContext<ProfileContextValue>({
  profile: null,
  ...EMPTY_LOADOUT,
  refreshProfile: async () => {},
  handlePetTap: async () => {},
});

export const ProfileProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loadout, setLoadout] = useState<Loadout>(EMPTY_LOADOUT);
  const { animalInventoryId, petTappedToday } = loadout;

  const refreshProfile = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    if (!userId) return;

    const loaded = await loadProfile(userId);
    if (loaded) setProfile(loaded);

    await unequipMismatched(userId, loaded);

    const { data: equipped, error } = await supabase
      .from("user_inventory")
      .select(
        "id, pet_name, last_pet_tap_date, item:item_master_id(image_path, type, display_slot, default_pet_name, hidden_stat_type, hidden_buff_value)",
      )
      .eq("user_id", userId)
      .eq("is_equipped", true);
    // Not "nothing equipped": the loadout could not be read, so leave it alone.
    if (error || !equipped) return;

    const rows = equipped as unknown as EquippedRow[];
    if (loaded) setProfile(await syncMaxHealth(userId, loaded, rows));
    setLoadout(deriveLoadout(rows, todayUtc()));
  }, []);

  const handlePetTap = useCallback(async () => {
    if (petTappedToday || !animalInventoryId) return;
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    if (!userId) return;
    const today = todayUtc();
    const { data: inv } = await supabase
      .from("user_inventory")
      .select("happiness")
      .eq("id", animalInventoryId)
      .single();
    const newHappiness = Math.min(10, (inv?.happiness ?? 5) + 1);
    await supabase
      .from("user_inventory")
      .update({
        last_pet_tap_date: today,
        happiness: newHappiness,
        happiness_decay_date: today,
      })
      .eq("id", animalInventoryId);
    await supabase
      .from("profiles")
      .update({ energeia_currency: (profile?.energeia_currency ?? 0) + 1 })
      .eq("id", userId);
    await refreshProfile();
  }, [petTappedToday, animalInventoryId, profile?.energeia_currency, refreshProfile]);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  return (
    <ProfileContext.Provider value={{ profile, ...loadout, refreshProfile, handlePetTap }}>
      {children}
    </ProfileContext.Provider>
  );
};

export const useProfile = () => useContext(ProfileContext);
