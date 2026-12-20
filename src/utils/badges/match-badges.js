import { buildDefenderStats, getPlayersFromAttendance, isTrackablePlayer, isValidTrackerMatch } from "../defender-stats.js";
import { aggregateLineupStatsForSeason, mergeLineupStatsAggregates } from "../player-position-aggregates.js";
import { flexibilityTag, linesFromPosCounts } from "../pitch-spread.js";
import { entry, makeBadge, rankRows } from "./rank.js";

/**
 * Badges worked out from the match sheets (attendance data): top defender, longest run of weeks
 * played, Utility + and Every position. `matchesBySeason` is { "2026": [match, ...] }.
 */

/** A defender needs this many defender appearances in a season to win the badge (the tab shows 5). */
export const DEFENDER_BADGE_MIN_MATCHES = 10;
/** Shortest run of consecutive weeks that earns the streak badge. */
export const STREAK_BADGE_MIN_WEEKS = 4;
/** Appearances with a listed position before Utility + is awarded. */
export const UTILITY_MIN_APPEARANCES = 10;

/** A position must turn up this often in a season to count as one the season's players could play. */
export const ALL_POSITIONS_MIN_USES = 5;
/** Fewer distinct positions than this and the season's sheets are too coarse to judge "every position". */
export const ALL_POSITIONS_MIN_SET = 6;
/** Line labels some older sheets use instead of a real position. */
const GENERIC_POSITIONS = new Set(["MID", "DEF", "FWD", "ATT", "OTHER"]);

const DAY_MS = 24 * 60 * 60 * 1000;

/** Monday of the week for a "dd/mm/yyyy" match date, as a day number, or null. */
const weekStart = (dateText) => {
  const [day, month, year] = String(dateText ?? "").split("/").map(Number);
  if (!day || !month || !year) return null;
  const time = Date.UTC(year, month - 1, day);
  const daysSinceMonday = (new Date(time).getUTCDay() + 6) % 7;
  return Math.round(time / DAY_MS) - daysSinceMonday;
};

/** Longest run of consecutive weeks each player appeared in, over the weeks that had a match played. */
export const longestWeekStreaks = (matches) => {
  const playedByWeek = new Map(); // week -> Set of names
  matches.forEach((match) => {
    if (!match?.matchPlayed || match.matchCancelled || match.isTournament) return;
    const week = weekStart(match.date);
    if (week == null) return;
    if (!playedByWeek.has(week)) playedByWeek.set(week, new Set());
    getPlayersFromAttendance(match.attendance).forEach((player) => {
      if (isTrackablePlayer(player.name)) playedByWeek.get(week).add(player.name);
    });
  });
  const weeks = [...playedByWeek.keys()].sort((a, b) => a - b);
  const best = new Map();
  const current = new Map();
  weeks.forEach((week) => {
    const present = playedByWeek.get(week);
    current.forEach((_, name) => {
      if (!present.has(name)) current.delete(name);
    });
    present.forEach((name) => {
      const run = (current.get(name) ?? 0) + 1;
      current.set(name, run);
      if (run > (best.get(name) ?? 0)) best.set(name, run);
    });
  });
  return best;
};

const defenderBadges = (matchesBySeason, liveSeason, defenderPositions) => {
  const out = [];
  Object.entries(matchesBySeason).forEach(([season, matches]) => {
    const valid = matches.filter((m) => isValidTrackerMatch(m, season));
    const stats = buildDefenderStats(valid, { minMatches: DEFENDER_BADGE_MIN_MATCHES, defenderPositions });
    rankRows(stats, (p) => p.avgConceded, { ascending: true })
      .filter((row) => row.rank === 1)
      .forEach((row) => out.push(entry(row.name, makeBadge("defender", { season, value: row.value.toFixed(2), liveSeason }))));
  });
  return out;
};

const streakBadges = (matchesBySeason, lineupSeasons, liveSeason) => {
  const out = [];
  lineupSeasons.forEach((season) => {
    const matches = matchesBySeason[season];
    if (!matches) return;
    const streaks = [...longestWeekStreaks(matches)].map(([name, weeks]) => ({ name, weeks }));
    rankRows(streaks, (p) => p.weeks, { minValue: STREAK_BADGE_MIN_WEEKS })
      .filter((row) => row.rank === 1)
      .forEach((row) => out.push(entry(row.name, makeBadge("streak", { season, value: row.value, liveSeason }))));
  });
  return out;
};

/** Utility +: listed at defence, midfield and attack across the seasons given (same rule as Who Plays Where). */
const utilityBadges = (matchesBySeason, utilitySeasons, eligibleByLower) => {
  if (!eligibleByLower || eligibleByLower.size === 0) return [];
  const aggregates = utilitySeasons
    .filter((season) => matchesBySeason[season])
    .map((season) => aggregateLineupStatsForSeason({ matches: matchesBySeason[season] }, eligibleByLower));
  const { positions } = mergeLineupStatsAggregates(aggregates);
  const out = [];
  positions.forEach((posMap, name) => {
    const counts = Object.fromEntries(posMap);
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    if (total < UTILITY_MIN_APPEARANCES) return;
    if (flexibilityTag(Object.keys(counts).length, linesFromPosCounts(counts)) === "utility") {
      out.push(entry(name, makeBadge("utility", { value: total })));
    }
  });
  return out;
};

/**
 * Every position: in one season, listed at each position the season's sheets use (GK, CB, LB, RB,
 * CM, LM, RM, ST in 2025 and 2026). Rotating-keeper stints do not count as GK. Sheets that list only
 * scorers can only undercount, so a player who shows all of them has genuinely played them all.
 */
const allRounderBadges = (matchesBySeason, liveSeason) => {
  const out = [];
  Object.entries(matchesBySeason).forEach(([season, matches]) => {
    const uses = new Map(); // position -> times used in the season
    const byPlayer = new Map(); // name -> Set of positions
    matches.forEach((match) => {
      if (!match?.matchPlayed || match.matchCancelled) return;
      getPlayersFromAttendance(match.attendance).forEach((player) => {
        const position = String(player.position || "").trim().toUpperCase();
        if (!position || GENERIC_POSITIONS.has(position) || !isTrackablePlayer(player.name)) return;
        uses.set(position, (uses.get(position) ?? 0) + 1);
        if (position === "GK" && player.rotatedGoalie) return;
        if (!byPlayer.has(player.name)) byPlayer.set(player.name, new Set());
        byPlayer.get(player.name).add(position);
      });
    });
    const seasonPositions = [...uses].filter(([, count]) => count >= ALL_POSITIONS_MIN_USES).map(([position]) => position);
    if (seasonPositions.length < ALL_POSITIONS_MIN_SET) return;
    byPlayer.forEach((played, name) => {
      if (seasonPositions.every((position) => played.has(position))) {
        out.push(entry(name, makeBadge("allRounder", { season, value: seasonPositions.length, liveSeason })));
      }
    });
  });
  return out;
};

export const buildMatchBadges = ({
  matchesBySeason,
  lineupSeasons = [],
  utilitySeasons = Object.keys(matchesBySeason ?? {}),
  eligibleByLower = null,
  defenderPositions,
  liveSeason = null,
}) => {
  const bySeason = matchesBySeason ?? {};
  return [
    ...defenderBadges(bySeason, liveSeason, defenderPositions),
    ...streakBadges(bySeason, lineupSeasons, liveSeason),
    ...utilityBadges(bySeason, utilitySeasons, eligibleByLower),
    ...allRounderBadges(bySeason, liveSeason),
  ];
};
