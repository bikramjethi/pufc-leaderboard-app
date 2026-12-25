import { supabase, isSupabaseConfigured } from "../../lib/supabaseClient";
import { photoFromRow } from "../../utils/member-profile.js";
import { withOverall } from "../../utils/fifa-cards.js";

const TABLE_MISSING = "PGRST205";
const FUNCTION_MISSING = "PGRST202";

const client = () => {
  if (!isSupabaseConfigured || !supabase) throw new Error("Player ratings need Supabase to be set up.");
  return supabase;
};

/** Setup problems get a clear hint; rule messages from the database (like "You cannot rate yourself.") pass through. */
const explain = (error) => {
  if (error?.code === TABLE_MISSING || error?.code === FUNCTION_MISSING) {
    return new Error("Player ratings are not in the database yet. Run supabase/schema.sql and then supabase/rls.sql.");
  }
  return new Error(error?.message || "Something went wrong with the ratings.");
};

const check = ({ data, error }) => {
  if (error) throw explain(error);
  return data;
};

/** Every card with 3 or more raters (averaged), each with its overall rating and photo. Open to guests. */
export const fetchFifaCards = async () =>
  (check(await client().rpc("get_fifa_cards")) ?? []).map((row) => ({
    ...withOverall(row),
    photo: photoFromRow(row),
  }));

/**
 * Players who can be rated, with how many teammates have rated them so far (no stats). Open to guests.
 * Fails quietly with [] if the database function is not there yet, so the gallery itself still loads.
 */
export const fetchCardWaitlist = async () => {
  const { data, error } = await client().rpc("get_fifa_card_waitlist");
  if (error) return [];
  return (data ?? []).map((row) => ({ ...row, raters: Number(row.raters), photo: photoFromRow(row) }));
};

/** How many players each member has rated, as { player_name, rated } rows (no names of who was rated). Open to guests. */
export const fetchRaterCounts = async () => check(await client().rpc("get_rater_counts")) ?? [];

/** The players a member can rate: everyone tracked, with their profile photo. Names sorted A-Z. */
export const fetchRatablePlayers = async () =>
  check(
    await client()
      .from("players")
      .select("id,player_name,member_profiles(photo_path,photo_updated_at)")
      .eq("is_tracked", true)
      .order("player_name", { ascending: true })
  ).map((row) => {
    const profile = Array.isArray(row.member_profiles) ? row.member_profiles[0] : row.member_profiles;
    return { id: row.id, name: row.player_name, photo: photoFromRow(profile) };
  });

/** The signed-in member's own votes (the database returns nobody else's), as plain rows. */
export const fetchMyVotes = async () =>
  check(
    await client()
      .from("player_rating_votes")
      .select("player_id,position,pac,sho,pas,dri,def,phy,updated_at")
      .order("updated_at", { ascending: false })
  );

/** Saves (or changes) my rating of one teammate. `stats` is { pac, sho, pas, dri, def, phy } as numbers. The position is the player's official one, chosen by the database. */
export const ratePlayer = async ({ playerId, stats }) =>
  check(
    await client().rpc("rate_player", {
      p_player_id: playerId,
      p_pac: stats.pac,
      p_sho: stats.sho,
      p_pas: stats.pas,
      p_dri: stats.dri,
      p_def: stats.def,
      p_phy: stats.phy,
    })
  );

/** Removes my rating of one teammate (row-level security only lets me remove my own). */
export const removeMyVote = async (playerId) =>
  check(await client().from("player_rating_votes").delete().eq("player_id", playerId));

/** Every official role (open to everyone): { player_id, player_name, position, player_type } rows. Players without one are not listed. */
export const fetchPlayerRoles = async () =>
  (check(await client().from("player_card_overrides").select("player_id,position,player_type,players(player_name)")) ?? []).map(
    ({ players, ...row }) => ({ ...row, player_name: players?.player_name ?? "" })
  );

/**
 * Staff: set a player's official role, or pass a null position to clear it. Resolves to how many of
 * their existing ratings were deleted (only when the role moves between goalkeeper and outfield).
 */
export const setPlayerRole = async ({ playerId, position, playerType = "" }) =>
  check(
    await client().rpc("staff_set_player_role", {
      p_player_id: playerId,
      p_position: position || null,
      p_player_type: playerType || null,
    })
  );

/** Staff: delete every vote one rater cast (or only the ones about `playerId`). Resolves to how many were removed. */
export const staffClearVotes = async (raterPlayerId, playerId = null) =>
  check(await client().rpc("staff_clear_rating_votes", { p_rater_player_id: raterPlayerId, p_player_id: playerId }));

/** Admin only: every member with a login and how many players they have rated (fresh on every call). */
export const fetchRatingRaters = async () => check(await client().rpc("admin_rating_raters")) ?? [];

/** Admin only: every rating one member has given, as rows with the rated player's name and photo. */
export const fetchRaterVotes = async (raterPlayerId) =>
  (check(await client().rpc("admin_rating_votes", { p_rater_player_id: raterPlayerId })) ?? []).map((row) => ({
    ...row,
    photo: photoFromRow(row),
  }));

/** Admin only: every rating given to anyone, with the rater's and the rated player's names (and photo). */
export const fetchAllRatingVotes = async () =>
  (check(await client().rpc("admin_all_rating_votes")) ?? []).map((row) => ({
    ...row,
    photo: photoFromRow(row),
  }));
