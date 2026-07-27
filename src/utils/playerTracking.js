import { config } from "../leaderboard-config.js";
import { getPlayerProfiles } from "../services/playerProfilesStore";

/**
 * Remote/local override: treat every profiled player as tracked in stats views.
 * Does not mutate player profile rows.
 */
export function isTrackingConfigBypassed() {
  return config.TRACKING?.bypassTrackingConfig === true;
}

/**
 * Whether a profile row counts toward stats leaderboard, Insights, scorers chart, etc.
 * Missing `isTracked` defaults to true (opt-out only when explicitly false).
 */
export function profileEntryIsTracked(profile) {
  if (!profile) return false;
  if (isTrackingConfigBypassed()) return true;
  return profile.isTracked !== false;
}

function buildStatsTrackedNameKeySet(profiles) {
  const set = new Set();
  for (const p of profiles || []) {
    const raw = p?.name;
    if (!raw) continue;
    const key = String(raw).trim().toLowerCase();
    if (!key || key === "others") continue;
    if (!profileEntryIsTracked(p)) continue;
    set.add(key);
  }
  return set;
}

/**
 * True if this sheet name is listed in player profiles and passes tracking rules.
 */
export function isStatsTrackedPlayerName(name, profiles = getPlayerProfiles()) {
  if (!name) return false;
  const key = String(name).trim().toLowerCase();
  if (!key || key === "others") return false;
  if (isTrackingConfigBypassed()) {
    return (profiles || []).some(
      (p) => String(p?.name || "").trim().toLowerCase() === key
    );
  }
  const trackedSet = buildStatsTrackedNameKeySet(profiles);
  return trackedSet.has(key);
}

export function filterPlayersForStatsLeaderboard(players, profiles = getPlayerProfiles()) {
  if (!Array.isArray(players)) return [];
  return players.filter((p) => isStatsTrackedPlayerName(p?.name, profiles));
}

/** Per-season arrays for the stats UI (leaderboard modal, etc.). */
export function filterLeaderboardDataByTracked(allSeasonData, profiles = getPlayerProfiles()) {
  if (!allSeasonData || typeof allSeasonData !== "object") return {};
  const out = {};
  for (const [year, list] of Object.entries(allSeasonData)) {
    out[year] = filterPlayersForStatsLeaderboard(list, profiles);
  }
  return out;
}
