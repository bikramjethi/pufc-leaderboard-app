/**
 * The season still being played (its badges are provisional), or null when there is none: the
 * default stats season, unless PLAYER_BADGES.finalSeasons lists it as finished.
 */
export const liveSeasonOf = (cfg) => {
  const season = cfg?.STATS_LEADERBOARD?.defaultSeason;
  if (season == null || season === "all") return null;
  const finished = (cfg?.PLAYER_BADGES?.finalSeasons ?? []).map(String);
  return finished.includes(String(season)) ? null : String(season);
};
