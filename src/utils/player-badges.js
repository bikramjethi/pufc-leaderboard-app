import { normalizeName } from "./member-match.js";

/**
 * Badges earned from real data (nobody fills these in): Ballon d'Or wins, season top scorer and
 * season attendance podium. Pure functions, so the rules are easy to read and change here.
 */

/** Attendance ranks that earn a badge (1 = most games played that season). */
export const ATTENDANCE_BADGE_TOP = 3;
/** Scorer ranks that earn a badge (1 = top scorer, ties share it). */
export const SCORER_BADGE_TOP = 1;

const BADGE_ORDER = { ballonDor: 0, topScorer: 1, attendance: 2 };

/** Competition ranking (1, 2, 2, 4): tied players share a rank. Rows with a value of 0 or less are skipped. */
const rankBy = (rows, getValue) => {
  const ranked = rows
    .map((row) => ({ name: row.name, value: Number(getValue(row)) || 0 }))
    .filter((row) => row.name && row.name !== "Others" && row.value > 0)
    .sort((a, b) => b.value - a.value);
  const out = [];
  ranked.forEach((row, index) => {
    const previous = out[index - 1];
    out.push({ ...row, rank: previous && previous.value === row.value ? previous.rank : index + 1 });
  });
  return out;
};

/**
 * Badge lists keyed by normalised player name (see normalizeName).
 *
 * @param seasonDataMap  { "2025": [{ name, goals, matches }], ... } the stats leaderboard per season
 * @param awards         annual-awards-data records; the first Ballon d'Or entry of a year is the winner
 * @param liveSeason     season still being played (its badges are marked `provisional`), or null
 *
 * Each badge: { id, type: "ballonDor" | "topScorer" | "attendance", season, rank, value, provisional }.
 * Newest season first within each type; Ballon d'Or, then top scorer, then attendance.
 */
export const buildPlayerBadges = ({ seasonDataMap, awards, liveSeason = null }) => {
  const byPlayer = new Map();
  const add = (name, badge) => {
    const key = normalizeName(name);
    if (!key) return;
    if (!byPlayer.has(key)) byPlayer.set(key, []);
    byPlayer.get(key).push({ ...badge, id: `${badge.type}-${badge.season}` });
  };

  (awards ?? []).forEach((record) => {
    const winner = record?.ballonDorWinners?.[0]?.playerName;
    if (winner?.trim()) {
      add(winner, { type: "ballonDor", season: String(record.year), rank: 1, value: null, provisional: false });
    }
  });

  Object.entries(seasonDataMap ?? {}).forEach(([season, rows]) => {
    const provisional = liveSeason != null && String(season) === String(liveSeason);
    const seasonRows = Array.isArray(rows) ? rows : [];
    rankBy(seasonRows, (row) => row.goals)
      .filter((row) => row.rank <= SCORER_BADGE_TOP)
      .forEach((row) => add(row.name, { type: "topScorer", season, rank: row.rank, value: row.value, provisional }));
    rankBy(seasonRows, (row) => row.matches)
      .filter((row) => row.rank <= ATTENDANCE_BADGE_TOP)
      .forEach((row) => add(row.name, { type: "attendance", season, rank: row.rank, value: row.value, provisional }));
  });

  byPlayer.forEach((badges) =>
    badges.sort(
      (a, b) =>
        BADGE_ORDER[a.type] - BADGE_ORDER[b.type] ||
        Number(b.season) - Number(a.season) ||
        a.rank - b.rank
    )
  );
  return byPlayer;
};

/** The badges for one player name (empty list when none). */
export const badgesFor = (badgesByPlayer, name) => badgesByPlayer?.get(normalizeName(name)) ?? [];

/** Hover text for a badge, e.g. "Attendance #2 in 2025 (74 games)". */
export const describeBadge = ({ type, season, rank, value, provisional }) => {
  const live = provisional ? ", season in progress" : "";
  if (type === "ballonDor") return `Ballon d'Or winner ${season}`;
  if (type === "topScorer") {
    return `${rank === 1 ? "Top scorer" : `#${rank} scorer`} ${season} (${value} goals${live})`;
  }
  return `Attendance #${rank} in ${season} (${value} games${live})`;
};
