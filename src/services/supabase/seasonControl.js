import { supabase, isSupabaseConfigured } from "../../lib/supabaseClient";
import { SEASON_CONTROL_KEY } from "../../utils/season-control.js";
import { writeCachedSeasonControl } from "../remoteConfig.js";
import { fetchAppConfig } from "./data.js";

const FUNCTION_MISSING = "PGRST202";

const client = () => {
  if (!isSupabaseConfigured || !supabase) throw new Error("Season Control needs Supabase to be set up.");
  return supabase;
};

/** Setup problems get a clear hint; rule messages from the database (like "Season 2027 is the default season") pass through. */
const check = ({ data, error }) => {
  if (error) {
    if (error.code === FUNCTION_MISSING) {
      throw new Error("Season Control is not in the database yet. Run supabase/season-control/01-season-control.sql in the Supabase SQL editor.");
    }
    throw new Error(error.message || "Something went wrong with Season Control.");
  }
  return data;
};

/** Admin: every season from 2026 with its status, whether it is the default, and its match counts (newest first). */
export const fetchSeasonOverview = async () => check(await client().rpc("admin_season_overview")) ?? [];

/** Keep this browser's copy of the season control current so the admin sees the change on the next reload. */
const refreshCache = async () => {
  try {
    writeCachedSeasonControl(await fetchAppConfig(SEASON_CONTROL_KEY));
  } catch {
    // The next page load fetches it again.
  }
};

/**
 * Admin: start a season (creates its match schedule if missing, marks it active, optionally makes it the default).
 * `weekend` and `midweek` are weekday numbers (0 Sunday ... 6 Saturday) or null for none.
 */
export const startSeason = async ({ season, makeDefault = true, weekend = 6, midweek = 2 }) => {
  const result = check(
    await client().rpc("admin_season_start", { p_season: season, p_make_default: makeDefault, p_weekend_dow: weekend, p_midweek_dow: midweek })
  );
  await refreshCache();
  return result;
};

/** Admin: pause ("paused") or resume ("active") a season. */
export const setSeasonStatus = async (season, status) => {
  const result = check(await client().rpc("admin_season_set_status", { p_season: season, p_status: status }));
  await refreshCache();
  return result;
};

/** Admin: the season every tab opens on. */
export const setDefaultSeason = async (season) => {
  const result = check(await client().rpc("admin_season_set_default", { p_season: season }));
  await refreshCache();
  return result;
};
