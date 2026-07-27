import { config } from "../leaderboard-config.js";
import { getPlayerProfiles } from "../services/playerProfilesStore";

/**
 * Remote/local override: treat every profiled player as tracked for a tab/module.
 * Does not mutate player profile rows.
 * @param {string} [moduleId] — nav tab id; falls back to global bypassTrackingConfig
 */
export function isTrackingConfigBypassed(moduleId) {
  const tracking = config.TRACKING || {};
  const byTab = tracking.bypassByTab;
  if (
    moduleId &&
    byTab &&
    Object.prototype.hasOwnProperty.call(byTab, moduleId)
  ) {
    return byTab[moduleId] === true;
  }
  return tracking.bypassTrackingConfig === true;
}

/**
 * Whether a profile row counts toward stats leaderboard, Insights, scorers chart, etc.
 * Missing `isTracked` defaults to true (opt-out only when explicitly false).
 * @param {object} profile
 * @param {string} [moduleId]
 */
export function profileEntryIsTracked(profile, moduleId) {
  if (!profile) return false;
  if (isTrackingConfigBypassed(moduleId)) return true;
  return profile.isTracked !== false;
}

function buildStatsTrackedNameKeySet(profiles, moduleId) {
  const set = new Set();
  for (const p of profiles || []) {
    const raw = p?.name;
    if (!raw) continue;
    const key = String(raw).trim().toLowerCase();
    if (!key || key === "others") continue;
    if (!profileEntryIsTracked(p, moduleId)) continue;
    set.add(key);
  }
  return set;
}

/**
 * True if this sheet name is listed in player profiles and passes tracking rules.
 * @param {string} name
 * @param {Array} [profiles]
 * @param {string} [moduleId]
 */
export function isStatsTrackedPlayerName(name, profiles = getPlayerProfiles(), moduleId) {
  if (!name) return false;
  const key = String(name).trim().toLowerCase();
  if (!key || key === "others") return false;
  if (isTrackingConfigBypassed(moduleId)) {
    return (profiles || []).some(
      (p) => String(p?.name || "").trim().toLowerCase() === key
    );
  }
  const trackedSet = buildStatsTrackedNameKeySet(profiles, moduleId);
  return trackedSet.has(key);
}

export function filterPlayersForStatsLeaderboard(
  players,
  profiles = getPlayerProfiles(),
  moduleId = "leaderboard"
) {
  if (!Array.isArray(players)) return [];
  return players.filter((p) => isStatsTrackedPlayerName(p?.name, profiles, moduleId));
}

/** Per-season arrays for the stats UI (leaderboard modal, etc.). */
export function filterLeaderboardDataByTracked(
  allSeasonData,
  profiles = getPlayerProfiles(),
  moduleId = "leaderboard"
) {
  if (!allSeasonData || typeof allSeasonData !== "object") return {};
  const out = {};
  for (const [year, list] of Object.entries(allSeasonData)) {
    out[year] = filterPlayersForStatsLeaderboard(list, profiles, moduleId);
  }
  return out;
}
