import { supabase } from "./supabase";

/**
 * Uses a buff consumable (the candle) through the server.
 *
 * One call takes the item from the bag and starts or extends the buff in a single
 * transaction, so the client never writes the buff itself. Returns the new end time.
 *
 * Throws on any error. The response can be lost after the change commits, so a
 * caller that gets an error should reload the bag and profile before it says anything.
 */
export async function consumeBuffItem(inventoryId: string): Promise<string> {
  const { data, error } = await supabase.rpc("use_consumable", { inventory_id: inventoryId });
  if (error) throw error;
  return data as string;
}
