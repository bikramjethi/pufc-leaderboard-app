// Import all season data
import data2024 from "../data/leaderboard-data/2024.json";
import data2025 from "../data/leaderboard-data/2025.json";
import data2026 from "../data/leaderboard-data/2026.json";
import { config } from "../leaderboard-config";
import { fetchStatsLeaderboardSeason } from "../services/supabase/data";

const leaderboardStaticData = {
    2024: data2024,
    2025: data2025,
    2026: data2026,
};

export const leaderboardData = leaderboardStaticData;

/** Seasons whose stats leaderboard is read from Supabase when enabled (2025 and earlier stay JSON). */
export const SUPABASE_STATS_LEADERBOARD_FROM_SEASON = 2026;

export function usesSupabaseStatsLeaderboard(season) {
  const seasonNum = Number(season);
  if (!Number.isFinite(seasonNum) || seasonNum < SUPABASE_STATS_LEADERBOARD_FROM_SEASON) {
    return false;
  }
  return Boolean(config.SUPABASE?.enabled && config.SUPABASE?.readModules?.statsLeaderboard);
}

export const getLeaderboardSeason = async (season) => {
  if (!usesSupabaseStatsLeaderboard(season)) {
    return leaderboardStaticData[season] || [];
  }
  try {
    return await fetchStatsLeaderboardSeason(season);
  } catch {
    return leaderboardStaticData[season] || [];
  }
};

export const getLeaderboardSeasonWithSource = async (season) => {
  if (!usesSupabaseStatsLeaderboard(season)) {
    return {
      data: leaderboardStaticData[season] || [],
      source: "json-fallback",
    };
  }
  try {
    const data = await fetchStatsLeaderboardSeason(season);
    return { data, source: "supabase" };
  } catch {
    return {
      data: leaderboardStaticData[season] || [],
      source: "json-fallback",
    };
  }
};

/**
 * Load per-season stats leaderboard rows for all-time aggregation.
 * 2026+ from Supabase when configured; 2025 and earlier from bundled JSON.
 */
export async function fetchAllTimeLeaderboardSource(seasons) {
  const seasonKeys = (seasons || []).map(String).filter(Boolean);
  const rows = await Promise.all(
    seasonKeys.map((season) => getLeaderboardSeasonWithSource(season))
  );
  const dataMap = {};
  const sourceMap = {};
  seasonKeys.forEach((season, index) => {
    dataMap[season] = rows[index]?.data || [];
    sourceMap[season] = rows[index]?.source || "json-fallback";
  });
  return { dataMap, sourceMap };
};