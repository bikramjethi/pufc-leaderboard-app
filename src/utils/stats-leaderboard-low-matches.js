/**
 * Low matches-played separator for the stats leaderboard.
 *
 * Players with few matches have skewed stats, so once the season is mature enough they are
 * listed in their own section below a separator row. Settings live in
 * `config.STATS_LEADERBOARD.lowMatchesSeparator` and can be overridden from the admin portal.
 */

const DEFAULTS = {
  enabled: true,
  maxMatchesPlayed: 10,
  minSeasonMatches: 25,
};

/** Admin-entered numbers can be missing, negative, fractional or non-numeric; use the default for those. */
const toWholeNumber = (value, fallback) => {
  if (value === null || value === undefined || value === "") return fallback;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.floor(number) : fallback;
};

export const resolveLowMatchesSeparatorConfig = (statsLeaderboardConfig) => {
  const raw = statsLeaderboardConfig?.lowMatchesSeparator;
  return {
    enabled: Boolean(raw?.enabled ?? DEFAULTS.enabled),
    maxMatchesPlayed: toWholeNumber(raw?.maxMatchesPlayed, DEFAULTS.maxMatchesPlayed),
    minSeasonMatches: toWholeNumber(raw?.minSeasonMatches, DEFAULTS.minSeasonMatches),
  };
};

/**
 * The data has no per-season total, so the busiest player's matches played stands in for
 * "matches the season has had".
 */
export const getSeasonMatchesPlayed = (players) =>
  players.reduce((max, player) => {
    if (player.name === "Others") return max;
    return Math.max(max, Number(player.matches) || 0);
  }, 0);

export const isLowMatchesPlayer = (player, maxMatchesPlayed) =>
  (Number(player.matches) || 0) <= maxMatchesPlayed;

/**
 * Returns the separator settings plus its label when the separator applies to these players,
 * otherwise null. `players` should be the full (unfiltered) player list for the season.
 */
export const getLowMatchesSeparator = (statsLeaderboardConfig, players) => {
  const settings = resolveLowMatchesSeparatorConfig(statsLeaderboardConfig);
  if (!settings.enabled) return null;
  if (getSeasonMatchesPlayed(players) < settings.minSeasonMatches) return null;
  return {
    ...settings,
    label: `${settings.maxMatchesPlayed} or fewer games played`,
  };
};

/** Stable split: each section keeps the relative order it already had. */
export const splitByMatchesPlayed = (sortedPlayers, maxMatchesPlayed) => {
  const qualified = [];
  const low = [];
  for (const player of sortedPlayers) {
    (isLowMatchesPlayer(player, maxMatchesPlayed) ? low : qualified).push(player);
  }
  return { qualified, low };
};
