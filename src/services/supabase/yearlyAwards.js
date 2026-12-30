import { supabase, isSupabaseConfigured } from "../../lib/supabaseClient";

const TABLE_MISSING = "PGRST205";
const FUNCTION_MISSING = "PGRST202";
const COLUMN_MISSING = "42703";

const client = () => {
  if (!isSupabaseConfigured || !supabase) throw new Error("The Yearly Awards need Supabase to be set up.");
  return supabase;
};

/** Setup problems get a clear hint; rule messages from the database (like "Voting is closed") pass through. */
const explain = (error) => {
  if ([TABLE_MISSING, FUNCTION_MISSING, COLUMN_MISSING].includes(error?.code)) {
    return new Error("The Yearly Awards are not (fully) in the database yet. Run the Yearly Awards blocks at the end of supabase/schema.sql and then supabase/rls.sql.");
  }
  return new Error(error?.message || "Something went wrong with the Yearly Awards.");
};

const check = ({ data, error }) => {
  if (error) throw explain(error);
  return data;
};

/** Admin: every season, newest first (drafts included). */
export const fetchYearlyAwardSeasons = async () =>
  check(await client().from("yearly_award_seasons").select("*").order("season_year", { ascending: false })) ?? [];

/** Everyone: the seasons that have left draft, newest first. */
export const fetchOpenYearlyAwardSeasons = async () =>
  check(await client().from("yearly_award_seasons").select("*").neq("status", "draft").order("season_year", { ascending: false })) ?? [];

/** Admin: start a season with the default awards, or with a copy of the awards of `copyFrom`. */
export const createYearlyAwardSeason = async ({ season, copyFrom = null }) =>
  check(await client().rpc("admin_yearly_award_create_season", { p_season: season, p_copy_from: copyFrom }));

/** Admin: change settings of one season (title, cut-off, tab visibility and label). The status has its own call. */
export const updateYearlyAwardSeason = async (season, patch) =>
  check(await client().from("yearly_award_seasons").update(patch).eq("season_year", season).select().single());

/** Admin: move a season to another status (the database refuses jumps that are not allowed). */
export const setYearlyAwardStatus = async (season, status) =>
  check(await client().rpc("admin_yearly_award_set_status", { p_season: season, p_status: status }));

/** The awards of a season, in order. */
export const fetchYearlyAwards = async (season) =>
  check(
    await client()
      .from("yearly_awards")
      .select("id,season_year,sort_order,emoji,label,description,eligibility")
      .eq("season_year", season)
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true })
  ) ?? [];

/** Admin: add an award (only while the season is a draft). */
export const addYearlyAward = async (season, award) =>
  check(await client().from("yearly_awards").insert({ season_year: season, ...award }).select().single());

/** Admin: change an award (only while the season is a draft). */
export const updateYearlyAward = async (id, patch) =>
  check(await client().from("yearly_awards").update(patch).eq("id", id).select().single());

/** Admin: remove an award (only while the season is a draft). */
export const deleteYearlyAward = async (id) => check(await client().from("yearly_awards").delete().eq("id", id));

/** Signed-in members: one row per player ({ player_id, player_name, award_ids }) with the awards they can be voted for in (never the caller). */
export const fetchYearlyAwardCandidates = async (season) =>
  check(await client().rpc("yearly_award_candidate_list", { p_season: season })) ?? [];

/** Admin: the players taken off an award's list, as { award_id, player_id, player_name } rows. */
export const fetchYearlyAwardExclusions = async (season) => {
  const rows = check(await client().from("yearly_award_exclusions").select("award_id,player_id,players(player_name)").eq("season_year", season)) ?? [];
  return rows.map((row) => ({ award_id: Number(row.award_id), player_id: Number(row.player_id), player_name: row.players?.player_name ?? `Player ${row.player_id}` }));
};

/** Admin: take a player off one award's list (or put them back). Excluding also removes the votes they got in that award. */
export const setYearlyAwardExcluded = async (award, player, excluded) =>
  check(await client().rpc("admin_yearly_award_set_excluded", { p_award: award, p_player: player, p_excluded: excluded }));

/** The signed-in member's own saved picks ({ award_id, nominee_player_id } rows). */
export const fetchMyYearlyAwardVotes = async (season) =>
  check(await client().from("yearly_award_votes").select("award_id,nominee_player_id").eq("season_year", season)) ?? [];

/** Cast or change the ballot: `picks` is [{ award_id, player_id }], one per award, blanks left out. */
export const castYearlyAwardVotes = async ({ season, picks }) =>
  check(await client().rpc("cast_yearly_award_votes", { p_season: season, p_picks: picks }));

/** Public: the winners of a published season (empty for any other status). */
export const fetchYearlyAwardResults = async (season) =>
  check(await client().rpc("get_yearly_award_results", { p_season: season })) ?? [];

/** Admin: the results page as it would look if the season were published now (live votes, any status). */
export const fetchYearlyAwardResultsPreview = async (season) =>
  check(await client().rpc("admin_yearly_award_results_preview", { p_season: season })) ?? [];

/** Admin: every player with votes in each award, with the count and place. */
export const fetchYearlyAwardTally = async (season) =>
  check(await client().rpc("admin_yearly_award_tally", { p_season: season })) ?? [];

/** Admin: every vote of a season as { award_id, voter_name, nominee_player_id, nominee_name, voted_at } (who picked whom). */
export const fetchYearlyAwardBallots = async (season) =>
  check(await client().rpc("admin_yearly_award_ballots", { p_season: season })) ?? [];

/** Admin: every active member plus anyone who voted, with how many awards they picked and when. */
export const fetchYearlyAwardTurnout = async (season) =>
  check(await client().rpc("admin_yearly_award_turnout", { p_season: season })) ?? [];

/** Admin: remove one member's picks (or everyone's, without `voter`) while the season is not published. */
export const clearYearlyAwardVotes = async (season, voter = null) =>
  check(await client().rpc("admin_yearly_award_clear_votes", { p_season: season, p_voter: voter }));
