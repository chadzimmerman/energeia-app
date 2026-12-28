import { supabase } from "./supabase";

/**
 * Changes to a group and its quest.
 *
 * Each one is a database function, because the rules cannot be left to the app:
 * who holds the invite code, how many members fit, and who may touch the quest.
 * See supabase/migrations/20261227000200_server_side_rules.sql.
 */

/** Longest invite code the input takes. Codes are 12 characters, and older ones 6. */
export const MAX_INVITE_CODE_LENGTH = 16;

const JOIN_RESULTS = ["joined", "not_found", "full", "already_in_group", "rate_limited"] as const;

export type JoinResult = (typeof JOIN_RESULTS)[number] | "failed" | "unknown";

/** Runs a database function, and returns whether it worked. */
async function run(name: string, args?: Record<string, unknown>): Promise<boolean> {
  const { error } = await (args ? supabase.rpc(name, args) : supabase.rpc(name));
  if (error) console.error(`${name} failed:`, error.message);
  return !error;
}

/** Creates a group with the player in it. */
export const createGroup = (name: string) => run("create_group", { group_name: name });

/** What a join did, going by whether the player is in a group now. */
async function resultFromMembership(): Promise<JoinResult> {
  const { data, error } = await supabase.rpc("get_my_group_id");
  if (error) return "unknown";
  return data ? "joined" : "failed";
}

/**
 * Joins the group with this code.
 *
 * Two calls, because the database only gives out the result of a join once it has
 * been saved.
 */
export async function joinGroup(inviteCode: string): Promise<JoinResult> {
  if (!(await run("join_group", { code: inviteCode.trim().toUpperCase() }))) return "failed";
  const { data } = await supabase.rpc("join_group_result");
  return JOIN_RESULTS.find((result) => result === data) ?? resultFromMembership();
}

export const leaveGroup = () => run("leave_group");

/** Starts a quest for the group, using up one of the player's notices. */
export const startGroupQuest = (questId: number) => run("start_group_quest", { quest: questId });

/** Ends the group's quest for every member. */
export const abandonGroupQuest = (questId: number) =>
  run("abandon_group_quest", { quest: questId });
