import { config } from "../leaderboard-config.js";
import { fetchAvailableSeasonYears, fetchSeasonMatches } from "./supabase/data";

const staticMatchFiles = import.meta.glob("../data/attendance-data/20*.json");
const STATIC_PATH = /attendance-data\/(\d{4})\.json$/;

/** The match sheets for a season: the database when it is in use, else the bundled file. */
export const loadSeasonMatches = async (season) => {
  if (config.SUPABASE?.enabled && Number(season) >= 2026) {
    try {
      return await fetchSeasonMatches(season);
    } catch {
      // fall back to the bundled sheets
    }
  }
  const load = staticMatchFiles[`../data/attendance-data/${season}.json`];
  if (!load) return [];
  const module = await load();
  return (module.default ?? module).matches ?? [];
};

/** Every season with match sheets, newest first: the bundled years plus any in the database. */
export const listSeasonYears = async () => {
  const years = new Set(Object.keys(staticMatchFiles).map((path) => path.match(STATIC_PATH)?.[1]).filter(Boolean));
  if (config.SUPABASE?.enabled) {
    try {
      (await fetchAvailableSeasonYears()).forEach((year) => years.add(String(year)));
    } catch {
      // the bundled years are still offered
    }
  }
  return [...years].sort((a, b) => Number(b) - Number(a));
};
