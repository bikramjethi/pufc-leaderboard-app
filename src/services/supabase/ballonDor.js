import { supabase, isSupabaseConfigured } from "../../lib/supabaseClient";

const TABLE_MISSING = "PGRST205";
const FUNCTION_MISSING = "PGRST202";
const COLUMN_MISSING = "42703";

const client = () => {
  if (!isSupabaseConfigured || !supabase) throw new Error("The Ballon d'Or needs Supabase to be set up.");
  return supabase;
};

/** Setup problems get a clear hint; rule messages from the database (like "Voting is not open") pass through. */
const explain = (error) => {
  if ([TABLE_MISSING, FUNCTION_MISSING, COLUMN_MISSING].includes(error?.code)) {
    return new Error("The Ballon d'Or is not (fully) in the database yet. Run the Ballon d'Or blocks of supabase/schema.sql and then supabase/rls.sql.");
  }
  return new Error(error?.message || "Something went wrong with the Ballon d'Or.");
};

const check = ({ data, error }) => {
  if (error) throw explain(error);
  return data;
};

/** Admin: every season, newest first (drafts included). */
export const fetchBallonDorSeasons = async () =>
  check(await client().from("ballon_dor_seasons").select("*").order("season_year", { ascending: false })) ?? [];

/** Admin: start a season, copying the settings of the latest earlier one (or of `copyFrom`). */
export const createBallonDorSeason = async ({ season, copyFrom = null }) =>
  check(await client().rpc("admin_ballon_dor_create_season", { p_season: season, p_copy_from: copyFrom }));

/** Admin: change settings of one season. `patch` uses the column names of ballon_dor_seasons. */
export const updateBallonDorSeason = async (season, patch) =>
  check(await client().from("ballon_dor_seasons").update(patch).eq("season_year", season).select().single());

/** Admin: (re)build the nominee list from that season's stats. Resolves to how many nominees there are. */
export const buildBallonDorNominees = async (season) =>
  check(await client().rpc("admin_ballon_dor_build_nominees", { p_season: season }));

/** Admin: move a season to another status (the database refuses jumps that are not allowed). */
export const setBallonDorStatus = async (season, status) =>
  check(await client().rpc("admin_ballon_dor_set_status", { p_season: season, p_status: status }));

/** The nominees of a season with their frozen stats, most matches played first. */
export const fetchBallonDorNominees = async (season) =>
  (
    check(
      await client()
        .from("ballon_dor_nominees")
        .select("player_id,matches_played,weekend_matches,weekday_matches,goals,hat_tricks,wins,win_pct,clean_sheets,is_goalkeeper,is_manual,players(player_name)")
        .eq("season_year", season)
    ) ?? []
  )
    .map(({ players, ...row }) => ({ ...row, player_name: players?.player_name ?? `#${row.player_id}` }))
    .sort((a, b) => b.matches_played - a.matches_played || a.player_name.localeCompare(b.player_name));

/** Games played that season, by kind, from the attendance summary: { weekend, weekday } or null when there is no row. */
export const fetchSeasonGameCounts = async (season) => {
  const row = check(
    await client().from("attendance_leaderboard_summary").select("weekend_games,midweek_games").eq("season_year", season).maybeSingle()
  );
  return row ? { weekend: row.weekend_games ?? 0, weekday: row.midweek_games ?? 0 } : null;
};

/**
 * How far this device's clock is from the database clock, in milliseconds (server minus device), so a
 * countdown to the voting cut-off matches what the database enforces. 0 when it cannot be read.
 */
export const fetchBallonDorClockOffset = async () => {
  try {
    const before = Date.now();
    const iso = check(await client().rpc("ballon_dor_server_time"));
    const after = Date.now();
    const server = new Date(iso).getTime();
    return Number.isFinite(server) ? server - (before + after) / 2 : 0;
  } catch {
    return 0;
  }
};

/** Seasons that have left draft (open to everyone). The page picks the latest with pickBallonDorSeason. */
export const fetchOpenBallonDorSeasons = async () =>
  check(await client().from("ballon_dor_seasons").select("*").neq("status", "draft").order("season_year", { ascending: false })) ?? [];

/** The signed-in member's own ballot for a season (the database returns nobody else's): { choice, nominee_player_id } rows. */
export const fetchMyBallonDorVotes = async (season) =>
  check(await client().from("ballon_dor_votes").select("choice,nominee_player_id").eq("season_year", season)) ?? [];

/** Cast or change my ballot: three different nominees, only while voting is open (the database checks). */
export const castBallonDorVotes = async ({ season, first, second, third }) =>
  check(await client().rpc("cast_ballon_dor_votes", { p_season: season, p_first: first, p_second: second, p_third: third }));

/** Admin: every nominee with their tally, place and reveal time, best first (counts the votes cast so far). */
export const fetchBallonDorStandings = async (season) =>
  check(await client().rpc("admin_ballon_dor_standings", { p_season: season })) ?? [];

/** Admin: every member with a login and who they voted for (all null until they vote). */
export const fetchBallonDorVoters = async (season) =>
  check(await client().rpc("admin_ballon_dor_votes", { p_season: season })) ?? [];

/** Admin: settle a tie. The lower number places higher; null clears it. */
export const setBallonDorTiebreak = async (season, playerId, order) =>
  check(
    await client()
      .from("ballon_dor_nominees")
      .update({ tiebreak_order: order })
      .eq("season_year", season)
      .eq("player_id", playerId)
      .select("player_id")
      .single()
  );

/** Admin: when one place is revealed (a time), or null to hide it again. */
export const setBallonDorReveal = async (season, place, at) =>
  check(await client().rpc("admin_ballon_dor_set_reveal", { p_season: season, p_place: place, p_at: at }));

/** Admin: reveal one place right now, by the database clock. */
export const revealBallonDorNow = async (season, place) =>
  check(await client().rpc("admin_ballon_dor_reveal_now", { p_season: season, p_place: place }));

/** Admin: schedule every published place: the last place at `startIso`, each place above it `gapSeconds` later. */
export const scheduleBallonDorReveals = async (season, startIso, gapSeconds) =>
  check(await client().rpc("admin_ballon_dor_schedule_reveals", { p_season: season, p_start: startIso, p_gap_seconds: gapSeconds }));

/** Admin: every published place with its points right now, ignoring the season status and the reveal times (the results page preview). */
export const fetchBallonDorResultsPreview = async (season) =>
  check(await client().rpc("admin_ballon_dor_results_preview", { p_season: season })) ?? [];

/** Public: the places revealed so far for a season (all of them once it is final), 1 = winner. */
export const fetchBallonDorResults = async (season) =>
  check(await client().rpc("get_ballon_dor_results", { p_season: season })) ?? [];
