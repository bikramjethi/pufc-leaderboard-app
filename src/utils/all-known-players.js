/**
 * Every player name that has ever appeared in *local* match attendance data
 * (the bundled, frozen pre-current-season JSON). The current/live season lives in
 * Supabase instead and isn't bundled at build time -- see
 * fetchAllKnownMatchPlayerNames() in services/supabase/data.js for that half.
 *
 * Reuses og-leaders-data.js's already-loaded attendance cache rather than adding
 * yet another import.meta.glob("../data/attendance-data/*.json") -- this pattern
 * is already duplicated across ~10 components, no need for an 11th copy.
 */
import { getOgLeaderSeasonKeys, matchDataByYearForOg } from "./og-leaders-data.js";

const NON_PLAYER_NAMES = new Set(["others"]);

/** @param {string} name */
export function isRealPlayerName(name) {
  const trimmed = String(name || "").trim();
  if (!trimmed || /\+\d+$/.test(trimmed)) return false;
  return !NON_PLAYER_NAMES.has(trimmed.toLowerCase());
}

/** @returns {string[]} */
export function getLocalMatchPlayerNames() {
  const names = new Set();
  for (const year of getOgLeaderSeasonKeys()) {
    const matches = matchDataByYearForOg[year]?.matches || [];
    for (const match of matches) {
      const attendance = match.attendance;
      if (!attendance || typeof attendance !== "object") continue;
      for (const teamPlayers of Object.values(attendance)) {
        if (!Array.isArray(teamPlayers)) continue;
        for (const player of teamPlayers) {
          if (isRealPlayerName(player?.name)) names.add(String(player.name).trim());
        }
      }
    }
  }
  return Array.from(names);
}
