import { supabase, isSupabaseConfigured } from "../../lib/supabaseClient";

const TABLE_MISSING = "PGRST205";
const FUNCTION_MISSING = "PGRST202";

/** False when the app runs without Supabase (no keys): the saved-lineup bar stays hidden. */
export const lineupsConfigured = Boolean(isSupabaseConfigured && supabase);

const client = () => {
  if (!isSupabaseConfigured || !supabase) throw new Error("Saved lineups need Supabase to be set up.");
  return supabase;
};

/** Turns a database error into text for the page: setup problems get a clear hint, rule messages pass through. */
const explain = (error) => {
  if (error?.code === TABLE_MISSING || error?.code === FUNCTION_MISSING) {
    return new Error("Saved lineups are not in the database yet. Run supabase/schema.sql and then supabase/rls.sql.");
  }
  return new Error(error?.message || "Something went wrong with the lineup.");
};

const check = ({ data, error }) => {
  if (error) throw explain(error);
  return data;
};

/**
 * Matches still to be played from `fromDate` (YYYY-MM-DD) on, soonest first, across seasons.
 * [{ id, date, day, matchDate, seasonYear, isTournament }]
 */
export const fetchUpcomingMatches = async (fromDate, limit = 12) =>
  check(
    await client()
      .from("weekly_tracker_matches")
      .select("id,date,day,match_date,season_year,is_tournament")
      .eq("match_played", false)
      .eq("match_cancelled", false)
      .gte("match_date", fromDate)
      .order("match_date", { ascending: true })
      .limit(limit)
  ).map((row) => ({
    id: row.id,
    date: row.date,
    day: row.day,
    matchDate: row.match_date,
    seasonYear: row.season_year,
    isTournament: Boolean(row.is_tournament),
  }));

const LINEUP_COLUMNS = "match_id,payload,updated_at,editor:players!match_lineups_updated_by_player_id_fkey(player_name)";

const toLineup = (row) => ({
  matchId: row.match_id,
  payload: row.payload,
  updatedAt: row.updated_at,
  editorName: row.editor?.player_name ?? null,
});

/** The saved lineups of the given matches: [{ matchId, payload, updatedAt, editorName }]. editorName is null for staff-only logins. */
export const fetchLineups = async (matchIds) => {
  if (!matchIds.length) return [];
  return check(await client().from("match_lineups").select(LINEUP_COLUMNS).in("match_id", matchIds)).map(toLineup);
};

/** Every saved lineup. The table stays tiny (a lineup goes when its match is played), so no filter is needed. */
export const fetchAllLineups = async () => check(await client().from("match_lineups").select(LINEUP_COLUMNS).limit(100)).map(toLineup);

/** Saves (replaces) a match's lineup; resolves to the time it was saved. */
export const saveLineup = async (matchId, payload) =>
  check(await client().rpc("save_match_lineup", { in_match_id: matchId, in_payload: payload }));

/** Staff only: removes a match's lineup. */
export const clearLineup = async (matchId) => {
  check(await client().rpc("clear_match_lineup", { in_match_id: matchId }));
};
