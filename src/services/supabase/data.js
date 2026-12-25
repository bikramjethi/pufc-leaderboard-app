import { supabase, isSupabaseConfigured } from "../../lib/supabaseClient";
import { PROFILE_COLUMNS } from "../../utils/member-profile.js";
import { DEFAULT_RONDO_LABELS, RONDO_TIMING_SETTINGS, parseTimingSeconds } from "../../utils/rondo.js";
import { SMART_TIP_KEYS, parseAllRondoSettings } from "../../utils/rondo-context.js";
import {
  normalizeAttendancePlayer,
  normalizeAttendanceSummary,
  normalizeStatsPlayer,
} from "./mappers";

const ensureClient = () => {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error("Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.");
  }
};

const normalizeMatchRow = (row) => {
  if (!row) return null;
  return {
    id: row.id,
    date: row.date || "",
    day: row.day || "Midweek",
    matchPlayed: row.match_played ?? row.matchPlayed ?? false,
    matchCancelled: row.match_cancelled ?? row.matchCancelled ?? false,
    isTournament: row.is_tournament ?? row.isTournament ?? false,
    isFullHouse: row.is_full_house ?? row.isFullHouse ?? false,
    isBackfilled: row.is_backfilled ?? row.isBackfilled ?? false,
    team1RotatingGoalie: row.team1_rotating_goalie ?? row.team1RotatingGoalie ?? false,
    team2RotatingGoalie: row.team2_rotating_goalie ?? row.team2RotatingGoalie ?? false,
    attendance: row.attendance || {},
    scoreline: row.scoreline || {},
    totalGoals: Number(row.total_goals ?? row.totalGoals ?? 0),
    matchNotes: row.match_notes ?? row.matchNotes ?? "",
  };
};

export const fetchWeeklyTrackerSeason = async (seasonYear) => {
  ensureClient();
  const { data, error } = await supabase
    .from("weekly_tracker_seasons")
    .select("season_year,total_goals,weekend_goals,weekday_goals,all_players")
    .eq("season_year", Number(seasonYear))
    .single();
  if (error) throw error;

  const matchesRes = await supabase
    .from("weekly_tracker_matches")
    .select("*")
    .eq("season_year", Number(seasonYear))
    .order("match_date", { ascending: true });
  if (matchesRes.error) throw matchesRes.error;

  return {
    season: String(data.season_year),
    totalGoals: Number(data.total_goals || 0),
    weekendGoals: Number(data.weekend_goals || 0),
    weekdayGoals: Number(data.weekday_goals || 0),
    allPlayers: Array.isArray(data.all_players) ? data.all_players : [],
    matches: (matchesRes.data || []).map(normalizeMatchRow),
  };
};

export const fetchAttendanceLeaderboard = async (seasonYear) => {
  ensureClient();
  const summaryRes = await supabase
    .from("attendance_leaderboard_summary")
    .select("*")
    .eq("season_year", Number(seasonYear))
    .single();
  if (summaryRes.error) throw summaryRes.error;

  const playersRes = await supabase
    .from("attendance_leaderboard_players")
    .select("*")
    .eq("season_year", Number(seasonYear))
    .order("sno", { ascending: true });
  if (playersRes.error) throw playersRes.error;

  return {
    summary: normalizeAttendanceSummary(summaryRes.data),
    players: (playersRes.data || []).map(normalizeAttendancePlayer),
  };
};

export const fetchStatsLeaderboardSeason = async (seasonYear) => {
  ensureClient();
  const { data, error } = await supabase
    .from("stats_leaderboard_players")
    .select("*")
    .eq("season_year", Number(seasonYear))
    .order("id", { ascending: true });
  if (error) throw error;
  return (data || []).map(normalizeStatsPlayer);
};

export const fetchAvailableSeasonYears = async () => {
  ensureClient();
  const { data, error } = await supabase
    .from("weekly_tracker_seasons")
    .select("season_year")
    .order("season_year", { ascending: false });
  if (error) throw error;
  return (data || []).map((row) => String(row.season_year));
};

/**
 * Every distinct player name that has ever appeared in a Supabase-backed season's
 * matches, read straight off weekly_tracker_seasons.all_players (kept current by
 * refresh_season_stats()) rather than re-deriving it from match attendance here.
 */
export const fetchAllKnownMatchPlayerNames = async () => {
  ensureClient();
  const { data, error } = await supabase.from("weekly_tracker_seasons").select("all_players");
  if (error) throw error;
  const names = new Set();
  (data || []).forEach((row) => {
    (Array.isArray(row.all_players) ? row.all_players : []).forEach((name) => {
      const trimmed = String(name || "").trim();
      if (trimmed) names.add(trimmed);
    });
  });
  return Array.from(names);
};

export const fetchSeasonMatches = async (seasonYear) => {
  ensureClient();
  const { data, error } = await supabase
    .from("weekly_tracker_matches")
    .select("*")
    .eq("season_year", Number(seasonYear))
    .order("match_date", { ascending: true });
  if (error) throw error;
  return (data || []).map(normalizeMatchRow);
};

export const fetchNextUnfilledMatchId = async (seasonYear) => {
  ensureClient();
  const todayIso = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("weekly_tracker_matches")
    .select("id")
    .eq("season_year", Number(seasonYear))
    .eq("match_played", false)
    .eq("match_cancelled", false)
    .lte("match_date", todayIso)
    .order("match_date", { ascending: true })
    .limit(1);
  if (error) throw error;
  return data?.[0]?.id || "";
};

/**
 * Same as fetchNextUnfilledMatchId, scoped to one calendar month of seasonYear.
 * Still requires match_date <= today, so a future month correctly returns "".
 * @param {number} seasonYear
 * @param {number} month 1-12
 */
export const fetchFirstUnfilledMatchIdForMonth = async (seasonYear, month) => {
  ensureClient();
  const todayIso = new Date().toISOString().slice(0, 10);
  const monthStr = String(month).padStart(2, "0");
  const startIso = `${seasonYear}-${monthStr}-01`;
  const nextMonth = Number(month) === 12 ? 1 : Number(month) + 1;
  const nextMonthYear = Number(month) === 12 ? Number(seasonYear) + 1 : Number(seasonYear);
  const endIso = `${nextMonthYear}-${String(nextMonth).padStart(2, "0")}-01`;
  const { data, error } = await supabase
    .from("weekly_tracker_matches")
    .select("id")
    .eq("season_year", Number(seasonYear))
    .eq("match_played", false)
    .eq("match_cancelled", false)
    .gte("match_date", startIso)
    .lt("match_date", endIso)
    .lte("match_date", todayIso)
    .order("match_date", { ascending: true })
    .limit(1);
  if (error) throw error;
  return data?.[0]?.id || "";
};

export const fetchMatchEntryById = async ({ matchId, seasonYear }) => {
  ensureClient();
  if (!matchId?.trim()) return null;

  let query = supabase
    .from("weekly_tracker_matches")
    .select("*")
    .eq("id", matchId.trim());

  if (seasonYear != null) {
    query = query.eq("season_year", Number(seasonYear));
  }

  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  if (!data) return null;

  return {
    id: data.id,
    date: data.date || "",
    day: data.day || "Midweek",
    matchPlayed: !!data.match_played,
    matchCancelled: !!data.match_cancelled,
    isTournament: !!data.is_tournament,
    isFullHouse: !!data.is_full_house,
    isBackfilled: !!data.is_backfilled,
    team1RotatingGoalie: !!data.team1_rotating_goalie,
    team2RotatingGoalie: !!data.team2_rotating_goalie,
    attendance: data.attendance || {},
    scoreline: data.scoreline || {},
    totalGoals: Number(data.total_goals || 0),
  };
};

export const saveMatchEntry = async ({ year, matchData }) => {
  ensureClient();
  const { data, error } = await supabase.rpc("upsert_match_entry", {
    in_season_year: Number(year),
    in_match_payload: matchData,
  });
  if (error) throw error;
  return data;
};

export const refreshSeasonStats = async (seasonYear) => {
  ensureClient();
  const { data, error } = await supabase.rpc("refresh_season_stats", {
    in_season_year: Number(seasonYear),
  });
  if (error) throw error;
  return data;
};

const normalizePlayerProfileRow = (row) => ({
  name: row?.player_name || "",
  groupAvailibility: row?.group_availability || "ALLGAMES",
  position: Array.isArray(row?.position) ? row.position : ["MID"],
  isTracked: row?.is_tracked !== false,
  excludeFromFreshLegs: row?.exclude_from_fresh_legs === true,
  needsLogin: row?.needs_login === true,
});

export const fetchPlayerProfiles = async () => {
  ensureClient();
  const { data, error } = await supabase
    .from("players")
    .select(
      "player_name,group_availability,position,is_tracked,exclude_from_fresh_legs,needs_login"
    )
    .order("player_name", { ascending: true });
  if (error) throw error;
  return (data || []).map(normalizePlayerProfileRow);
};

const toPlayerRow = (profile) => {
  const row = {
    player_name: String(profile?.name || "").trim(),
    group_availability: String(profile?.groupAvailibility || "ALLGAMES").trim().toUpperCase(),
    position: Array.isArray(profile?.position) ? profile.position : ["MID"],
    is_tracked: profile?.isTracked !== false,
    exclude_from_fresh_legs: profile?.excludeFromFreshLegs === true,
    needs_login: profile?.needsLogin === true,
  };
  if (!row.player_name) throw new Error("Player name is required.");
  return row;
};

export const upsertPlayerProfile = async (profile) => {
  ensureClient();
  const { error } = await supabase
    .from("players")
    .upsert(toPlayerRow(profile), { onConflict: "player_name" });
  if (error) throw error;
};

/**
 * Upsert many profiles in a single request, so the batch succeeds or fails as a whole.
 * Callers must pass unique names: Postgres rejects an upsert that hits one row twice.
 */
export const upsertPlayerProfiles = async (profiles) => {
  ensureClient();
  const rows = (profiles || []).map(toPlayerRow);
  if (rows.length === 0) return;
  const { error } = await supabase.from("players").upsert(rows, { onConflict: "player_name" });
  if (error) throw error;
};

export const deletePlayerProfile = async (playerName) => {
  ensureClient();
  const { error } = await supabase
    .from("players")
    .delete()
    .eq("player_name", String(playerName || "").trim());
  if (error) throw error;
};

const TABLE_MISSING = "PGRST205";
const explainMissingProfilesTable = (error) => {
  if (error?.code === TABLE_MISSING) {
    return new Error("member_profiles is not in the database yet. Run supabase/schema.sql and rls.sql.");
  }
  return error;
};

/** Every member's optional profile, each with the player's name. Public data. */
export const fetchMemberProfiles = async () => {
  ensureClient();
  const { data, error } = await supabase
    .from("member_profiles")
    .select(`${PROFILE_COLUMNS},players(player_name)`);
  if (error) throw explainMissingProfilesTable(error);
  return (data || []).map(({ players, ...row }) => ({ ...row, player_name: players?.player_name ?? "" }));
};

/** The signed-in member's own profile row, or null if they have not saved one yet. */
export const fetchMyMemberProfile = async (playerId) => {
  ensureClient();
  const { data, error } = await supabase
    .from("member_profiles")
    .select(PROFILE_COLUMNS)
    .eq("player_id", playerId)
    .maybeSingle();
  if (error) throw explainMissingProfilesTable(error);
  return data;
};

/** Create or update a member's profile. `row` uses the database column names (profileToRow). */
export const saveMemberProfile = async (playerId, row) => {
  ensureClient();
  const { error } = await supabase
    .from("member_profiles")
    .upsert({ ...row, player_id: playerId, updated_at: new Date().toISOString() }, { onConflict: "player_id" });
  if (error) throw explainMissingProfilesTable(error);
};

const PHOTO_BUCKET = "player-photos";

/** Public URL of an uploaded profile photo; `version` (the upload time) busts the browser cache. */
export const getPlayerPhotoUrl = (photo) => {
  if (!photo?.path || !supabase) return null;
  const { data } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(photo.path);
  return photo.version ? `${data.publicUrl}?v=${encodeURIComponent(photo.version)}` : data.publicUrl;
};

/** Every uploaded profile photo as { name, photo: { path, version } }. Public data; members without one are left out. */
export const fetchPlayerPhotos = async () => {
  ensureClient();
  const { data, error } = await supabase
    .from("member_profiles")
    .select("photo_path,photo_updated_at,players(player_name)")
    .not("photo_path", "is", null);
  if (error) throw explainMissingProfilesTable(error);
  return (data || [])
    .filter((row) => row.players?.player_name)
    .map((row) => ({
      name: row.players.player_name,
      photo: { path: row.photo_path, version: row.photo_updated_at ?? "" },
    }));
};

/**
 * Store the member's photo (already resized to JPEG) as <playerId>.jpg, replacing any earlier one,
 * and record it on their profile. Returns { path, version }. The storage policy only lets a member
 * write the file named after their own player.
 */
export const uploadMemberPhoto = async (playerId, blob) => {
  ensureClient();
  const path = `${playerId}.jpg`;
  const { error: uploadError } = await supabase.storage
    .from(PHOTO_BUCKET)
    .upload(path, blob, { upsert: true, contentType: "image/jpeg", cacheControl: "31536000" });
  if (uploadError) throw uploadError;
  const version = new Date().toISOString();
  const { error } = await supabase
    .from("member_profiles")
    .upsert({ player_id: playerId, photo_path: path, photo_updated_at: version }, { onConflict: "player_id" });
  if (error) throw explainMissingProfilesTable(error);
  return { path, version };
};

/** Remove the member's photo; their card goes back to the default picture. */
export const removeMemberPhoto = async (playerId) => {
  ensureClient();
  const { error } = await supabase
    .from("member_profiles")
    .upsert({ player_id: playerId, photo_path: null, photo_updated_at: null }, { onConflict: "player_id" });
  if (error) throw explainMissingProfilesTable(error);
  const { error: removeError } = await supabase.storage.from(PHOTO_BUCKET).remove([`${playerId}.jpg`]);
  if (removeError) throw removeError;
};

const explainMissingPrivateTable = (error) =>
  error?.code === TABLE_MISSING
    ? new Error("member_private is not in the database yet. Run supabase/schema.sql and rls.sql.")
    : error;

/** The member's own private details (date of birth), or null if none saved. Only they and admins can read it. */
export const fetchMyPrivateDetails = async (playerId) => {
  ensureClient();
  const { data, error } = await supabase
    .from("member_private")
    .select("date_of_birth")
    .eq("player_id", playerId)
    .maybeSingle();
  if (error) throw explainMissingPrivateTable(error);
  return data;
};

/** Save (or clear, with null) the member's date of birth as "YYYY-MM-DD". */
export const saveMyPrivateDetails = async (playerId, { dateOfBirth }) => {
  ensureClient();
  const { error } = await supabase
    .from("member_private")
    .upsert(
      { player_id: playerId, date_of_birth: dateOfBirth || null, updated_at: new Date().toISOString() },
      { onConflict: "player_id" }
    );
  if (error) throw explainMissingPrivateTable(error);
};

/**
 * Rondo's tips, oldest first. Returns null when the table is not in the database yet, so the app
 * can fall back to its built-in tips instead of showing an error to visitors.
 */
export const fetchRondoSuggestions = async () => {
  ensureClient();
  const { data, error } = await supabase
    .from("rondo_suggestions")
    .select("id,message,url,created_at")
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (error) {
    if (error.code === TABLE_MISSING) return null;
    throw error;
  }
  return data || [];
};

const explainMissingRondoTable = (error) =>
  error?.code === TABLE_MISSING
    ? new Error("rondo_suggestions is not in the database yet. Run supabase/schema.sql and rls.sql.")
    : error;

const RONDO_CONFIG_KEY = "rondo";

/** Everything staff set about Rondo (hello, gap between tips, theme tip), parsed; missing means built-in. */
export const fetchRondoSettings = async () => parseAllRondoSettings(await fetchAppConfig(RONDO_CONFIG_KEY));

/**
 * Change some of Rondo's settings without touching the others (they share one app_config row).
 * A key set to null is removed, so the built-in value is used again.
 */
const updateRondoSettings = async (patch) => {
  const next = { ...((await fetchAppConfig(RONDO_CONFIG_KEY)) ?? {}) };
  Object.entries(patch).forEach(([key, value]) => {
    if (value === null || value === undefined) delete next[key];
    else next[key] = value;
  });
  await upsertAppConfig({ key: RONDO_CONFIG_KEY, value: next });
};

/** Save Rondo's hello; an empty text removes it so the built-in hello is used again. */
export const saveRondoGreeting = (greeting) =>
  updateRondoSettings({ greeting: String(greeting ?? "").trim() || null });

/**
 * Save the timing values ({ firstDelaySeconds, tipGapSeconds, bubbleSeconds }); a missing, invalid or
 * built-in-equal value is removed so the built-in one is used.
 */
export const saveRondoTiming = (timing) =>
  updateRondoSettings(
    Object.fromEntries(
      Object.entries(RONDO_TIMING_SETTINGS).map(([key, { fallback }]) => {
        const seconds = parseTimingSeconds(key, timing?.[key]);
        return [key, seconds === null || seconds === fallback ? null : seconds];
      })
    )
  );

/** Save the button texts ({ roam }); empty ones are removed (built-in text). */
export const saveRondoLabels = (labels) => {
  const saved = Object.fromEntries(
    Object.keys(DEFAULT_RONDO_LABELS)
      .map((key) => [key, String(labels?.[key] ?? "").trim()])
      .filter(([, text]) => text)
  );
  return updateRondoSettings({ labels: Object.keys(saved).length ? saved : null });
};

/**
 * Save the smart tips ({ birthday, profile, overtake }, each { text, enabled }). Only what differs from
 * the built-in is stored: custom text, or enabled false.
 */
export const saveRondoSmartTips = (tips) => {
  const saved = {};
  SMART_TIP_KEYS.forEach((key) => {
    const text = String(tips?.[key]?.text ?? "").trim();
    const entry = { ...(text ? { text } : {}), ...(tips?.[key]?.enabled === false ? { enabled: false } : {}) };
    if (Object.keys(entry).length) saved[key] = entry;
  });
  return updateRondoSettings({ smartTips: Object.keys(saved).length ? saved : null });
};

/** Save the theme tip's text (empty = built-in) and whether Rondo shows it at all. */
export const saveRondoThemeTip = ({ text, enabled }) =>
  updateRondoSettings({
    themeTip: String(text ?? "").trim() || null,
    themeTipEnabled: enabled === false ? false : null,
  });

export const addRondoSuggestion = async ({ message, url }) => {
  ensureClient();
  const { data, error } = await supabase
    .from("rondo_suggestions")
    .insert({ message, url })
    .select("id,message,url,created_at")
    .single();
  if (error) throw explainMissingRondoTable(error);
  return data;
};

export const updateRondoSuggestion = async (id, { message, url }) => {
  ensureClient();
  const { error } = await supabase.from("rondo_suggestions").update({ message, url }).eq("id", id);
  if (error) throw explainMissingRondoTable(error);
};

export const deleteRondoSuggestion = async (id) => {
  ensureClient();
  const { error } = await supabase.from("rondo_suggestions").delete().eq("id", id);
  if (error) throw explainMissingRondoTable(error);
};

const explainMissingTickerTable = (error) =>
  error?.code === TABLE_MISSING
    ? new Error("ticker_messages is not in the database yet. Run supabase/schema.sql and rls.sql.")
    : error;

/**
 * The leaderboard ticker messages as { id, message } rows, oldest first. Returns null when the
 * table is not in the database yet, so the app can fall back to src/ticker-messages.js.
 */
export const fetchTickerMessages = async () => {
  ensureClient();
  const { data, error } = await supabase
    .from("ticker_messages")
    .select("id,message")
    .order("id", { ascending: true });
  if (error) {
    if (error.code === TABLE_MISSING) return null;
    throw error;
  }
  return data || [];
};

/** Admin only (the database refuses anyone else). Resolves to the new { id, message } row. */
export const addTickerMessage = async (message) => {
  ensureClient();
  const { data, error } = await supabase.from("ticker_messages").insert({ message }).select("id,message").single();
  if (error) throw explainMissingTickerTable(error);
  return data;
};

/** Admin only. */
export const deleteTickerMessage = async (id) => {
  ensureClient();
  const { error } = await supabase.from("ticker_messages").delete().eq("id", id);
  if (error) throw explainMissingTickerTable(error);
};

const BIRTHDAY_COLUMNS = "id,month,day,player_name,greeting,rondo_message,enabled";
const UNIQUE_VIOLATION = "23505";

const explainBirthdayError = (error) => {
  if (error?.code === TABLE_MISSING) {
    return new Error("birthday_celebrations is not in the database yet. Run supabase/schema.sql and rls.sql.");
  }
  if (error?.code === UNIQUE_VIOLATION) return new Error("That date already has a celebration. Edit it instead.");
  return error;
};

/** Every birthday celebration (open to guests, so the site can celebrate). Returns null when the table is not there yet. */
export const fetchBirthdayCelebrations = async () => {
  ensureClient();
  const { data, error } = await supabase
    .from("birthday_celebrations")
    .select(BIRTHDAY_COLUMNS)
    .order("month", { ascending: true })
    .order("day", { ascending: true });
  if (error) {
    if (error.code === TABLE_MISSING) return null;
    throw error;
  }
  return data || [];
};

/** Admin only. Adds a celebration (no `id`) or changes one (with `id`); resolves to the saved row. */
export const saveBirthdayCelebration = async ({ id = null, month, day, playerName, greeting, rondoMessage, enabled }) => {
  ensureClient();
  const row = {
    month,
    day,
    player_name: playerName.trim(),
    greeting: greeting.trim(),
    rondo_message: rondoMessage.trim(),
    enabled,
    updated_at: new Date().toISOString(),
  };
  const query = id
    ? supabase.from("birthday_celebrations").update(row).eq("id", id)
    : supabase.from("birthday_celebrations").insert(row);
  const { data, error } = await query.select(BIRTHDAY_COLUMNS).single();
  if (error) throw explainBirthdayError(error);
  return data;
};

/** Admin only. */
export const deleteBirthdayCelebration = async (id) => {
  ensureClient();
  const { error } = await supabase.from("birthday_celebrations").delete().eq("id", id);
  if (error) throw explainBirthdayError(error);
};

const FUNCTION_MISSING = "PGRST202";

/** Admin only: every member login with its last sign-in (see get_member_logins() in rls.sql). */
export const fetchMemberLogins = async () => {
  ensureClient();
  const { data, error } = await supabase.rpc("get_member_logins");
  if (error) {
    if (error.code === FUNCTION_MISSING) {
      throw new Error("get_member_logins() is not in the database yet. Run supabase/rls.sql.");
    }
    throw error;
  }
  return data || [];
};

export const fetchAppConfig = async (key) => {
  ensureClient();
  const { data, error } = await supabase
    .from("app_config")
    .select("value")
    .eq("key", String(key))
    .maybeSingle();
  if (error) throw error;
  return data?.value ?? null;
};

export const upsertAppConfig = async ({ key, value }) => {
  ensureClient();
  const { error } = await supabase.from("app_config").upsert(
    {
      key: String(key),
      value,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" }
  );
  if (error) throw error;
};

