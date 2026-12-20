import { normalizeName } from "./member-match.js";

/**
 * Badges earned from real data (nobody fills these in): Hall of Fame induction, Ballon d'Or wins,
 * season top scorer, season attendance podium and career hat-tricks. Pure functions, so the rules are easy to read and change here.
 */

/** Attendance ranks that earn a badge (1 = most games played that season). */
export const ATTENDANCE_BADGE_TOP = 3;
/** Scorer ranks that earn a badge (1 = top scorer, ties share it). */
export const SCORER_BADGE_TOP = 1;

/** Career hat-tricks needed for each tier, best first: gold at 10, silver at 5, bronze at 1. */
export const HAT_TRICK_TIERS = [10, 5, 1];

const BADGE_ORDER = { hallOfFame: 0, ballonDor: 1, topScorer: 2, attendance: 3, hatTricks: 4 };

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
 * @param hallOfFame     hall-of-fame records ({ name, inductionYear, achievements })
 * @param liveSeason     season still being played (its badges are marked `provisional`), or null
 *
 * Each badge: { id, type: "hallOfFame" | "ballonDor" | "topScorer" | "attendance" | "hatTricks",
 * season, rank, value, provisional }. For hall of fame `season` is the induction year and `value`
 * the achievements; for hat-tricks `season` is null, `value` the career total and `rank` the tier
 * (1 gold, 2 silver, 3 bronze). Order: hall of fame, Ballon d'Or, top scorer, attendance, hat-tricks;
 * newest season first within a type.
 */
export const buildPlayerBadges = ({ seasonDataMap, awards, hallOfFame = [], liveSeason = null }) => {
  const byPlayer = new Map();
  const add = (name, badge) => {
    const key = normalizeName(name);
    if (!key) return;
    if (!byPlayer.has(key)) byPlayer.set(key, []);
    byPlayer.get(key).push({ ...badge, id: `${badge.type}-${badge.season}` });
  };

  (hallOfFame ?? []).forEach((member) => {
    add(member?.name, {
      type: "hallOfFame",
      season: member?.inductionYear ? String(member.inductionYear) : null,
      rank: 1,
      value: member?.achievements ?? [],
      provisional: false,
    });
  });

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

  // Career hat-tricks: one badge per player, summed over every season.
  const hatTrickTotals = new Map();
  Object.values(seasonDataMap ?? {}).forEach((rows) => {
    (Array.isArray(rows) ? rows : []).forEach((row) => {
      if (!row?.name || row.name === "Others") return;
      hatTrickTotals.set(row.name, (hatTrickTotals.get(row.name) ?? 0) + (Number(row.hatTricks) || 0));
    });
  });
  hatTrickTotals.forEach((total, name) => {
    const tierIndex = HAT_TRICK_TIERS.findIndex((minimum) => total >= minimum);
    if (tierIndex === -1) return;
    add(name, { type: "hatTricks", season: null, rank: tierIndex + 1, value: total, provisional: false });
  });

  byPlayer.forEach((badges) =>
    badges.sort(
      (a, b) =>
        BADGE_ORDER[a.type] - BADGE_ORDER[b.type] ||
        Number(b.season ?? 0) - Number(a.season ?? 0) ||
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
  if (type === "hallOfFame") {
    const what = Array.isArray(value) && value.length ? ` (${value.join(", ")})` : "";
    return `Hall of Fame${season ? `, inducted ${season}` : ""}${what}`;
  }
  if (type === "hatTricks") return `${value} career hat-trick${value === 1 ? "" : "s"}`;
  if (type === "ballonDor") return `Ballon d'Or winner ${season}`;
  if (type === "topScorer") {
    return `${rank === 1 ? "Top scorer" : `#${rank} scorer`} ${season} (${value} goals${live})`;
  }
  return `Attendance #${rank} in ${season} (${value} games${live})`;
};
