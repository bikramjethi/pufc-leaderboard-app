import { isSupabaseConfigured } from "../lib/supabaseClient";
import { fetchSeasonMatches } from "./supabase/data";

// The bundled season files, loaded only when needed (older seasons, or when the database is not reachable).
const bundledSeasons = import.meta.glob("../data/attendance-data/*.json");

/**
 * Every match row of a season for the Year in Review. The database is the source; the bundled file
 * is the fallback when Supabase is not set up, fails, or has nothing for that year. Returns [] when
 * neither has the season.
 */
export const loadSeasonMatches = async (year) => {
  if (isSupabaseConfigured) {
    try {
      const rows = await fetchSeasonMatches(year);
      if (rows.length > 0) return rows;
    } catch {
      // fall through to the bundled data
    }
  }
  const load = bundledSeasons[`../data/attendance-data/${year}.json`];
  if (!load) return [];
  const file = await load();
  return (file.default ?? file).matches ?? [];
};
