import { normalizeName } from "../member-match.js";

/**
 * Helpers shared by every badge builder. A builder returns a list of entries
 * `{ name, badge }`; collectBadges (utils/player-badges.js) turns the lists into per-player badges.
 */

/** The player name is kept as printed; collectBadges normalises it for lookups. */
export const entry = (name, badge) => ({ name, badge });

/** Build one badge object; `provisional` marks a season that is still being played. */
export const makeBadge = (type, { season = null, rank = 1, value = null, liveSeason = null, bySeason = null, wins = null } = {}) => ({
  type,
  season: season == null ? null : String(season),
  rank,
  value,
  provisional: season != null && liveSeason != null && String(season) === String(liveSeason),
  // For badges that add up over seasons: [{ season, count }], newest first.
  bySeason,
  // ...and the individual wins behind the count, newest first (see scorer-badges.js).
  wins,
});

/**
 * Competition ranking (1, 2, 2, 4): tied players share a rank. Rows with no name, "Others", or no
 * value to rank on are skipped. `ascending` ranks lower values first (e.g. goals conceded).
 *
 * @param rows       anything with a `name`
 * @param getValue   row => number to rank on; return null/NaN to skip the row
 * @returns {{ name: string, value: number, rank: number }[]} best first
 */
export const rankRows = (rows, getValue, { ascending = false, minValue = null } = {}) => {
  const scored = (rows ?? [])
    .map((row) => ({ name: row?.name, value: Number(getValue(row)) }))
    .filter((row) => row.name && row.name !== "Others" && Number.isFinite(row.value))
    .filter((row) => (minValue == null ? true : row.value >= minValue))
    .sort((a, b) => (ascending ? a.value - b.value : b.value - a.value));
  const ranked = [];
  scored.forEach((row, index) => {
    const previous = ranked[index - 1];
    ranked.push({ ...row, rank: previous && previous.value === row.value ? previous.rank : index + 1 });
  });
  return ranked;
};

/** 1 (best) .. tiers.length for the first threshold the total reaches, or 0 when below them all. */
export const tierFor = (total, tiersBestFirst) => {
  const index = tiersBestFirst.findIndex((minimum) => total >= minimum);
  return index === -1 ? 0 : index + 1;
};

/** Round for ranking floats so 0.5 and 0.5000000001 tie. */
export const round3 = (value) => Math.round(value * 1000) / 1000;

export { normalizeName };
