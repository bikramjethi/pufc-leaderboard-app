import { entry, makeBadge, rankRows, round3, tierFor } from "./rank.js";
import { SCORER_BADGE_TOP, ATTENDANCE_BADGE_TOP, RATE_BADGE_MIN_MATCHES, HAT_TRICK_TIERS, EVER_PRESENT_TIERS, GOAL_MILESTONE_STEP, goalMilestone } from "./badge-rules.js";

/** Badges worked out from the season stats leaderboards (rows of { name, goals, matches, ... }). */

const seasonRows = (seasonDataMap) =>
  Object.entries(seasonDataMap ?? {})
    .map(([season, rows]) => [season, Array.isArray(rows) ? rows : []])
    .sort((a, b) => Number(a[0]) - Number(b[0]));

/**
 * Season-by-season badges: scorer, attendance, winner, efficiency king, own goals. (Clean sheets are
 * a career count, see careerBadges.)
 */
const seasonBadges = (seasons, liveSeason) => {
  const out = [];
  const topRanked = (season, rows, getValue, type, { top = 1, minValue = 1, format = (v) => v, ...rest } = {}) => {
    rankRows(rows, getValue, { minValue })
      .filter((row) => row.rank <= top)
      .forEach((row) =>
        out.push(entry(row.name, makeBadge(type, { season, rank: row.rank, value: format(row.value), liveSeason, ...rest })))
      );
  };

  seasons.forEach(([season, rows]) => {
    topRanked(season, rows, (r) => r.goals, "topScorer", { top: SCORER_BADGE_TOP });
    topRanked(season, rows, (r) => r.matches, "attendance", { top: ATTENDANCE_BADGE_TOP });
    topRanked(season, rows, (r) => r.ownGoals, "ownGoals");

    const enoughGames = rows.filter((r) => Number(r.matches) >= RATE_BADGE_MIN_MATCHES);
    topRanked(season, enoughGames, (r) => round3(r.wins / r.matches), "winner", { minValue: 0.001 });
    topRanked(season, enoughGames, (r) => round3(r.goals / r.matches), "efficiency", {
      minValue: 0.001,
      format: (v) => v.toFixed(2),
    });
  });
  return out;
};

/**
 * Career badges: hat-tricks, century club (goals) and ever-present (appearances), summed over seasons,
 * plus the clean-sheet count (with its split per season, newest first). The clean-sheet badge is not
 * clickable: before 2026 the leaderboard only has a total per season, not the matches behind it.
 */
const careerBadges = (seasons) => {
  const totals = new Map();
  seasons.forEach(([season, rows]) =>
    rows.forEach((row) => {
      if (!row?.name || row.name === "Others") return;
      const t = totals.get(row.name) ?? { hatTricks: 0, goals: 0, matches: 0, cleanSheets: 0, cleanSheetsBySeason: [] };
      t.hatTricks += Number(row.hatTricks) || 0;
      t.goals += Number(row.goals) || 0;
      t.matches += Number(row.matches) || 0;
      const cleanSheets = Number(row.cleanSheets) || 0;
      if (cleanSheets > 0) {
        t.cleanSheets += cleanSheets;
        t.cleanSheetsBySeason.unshift({ season, count: cleanSheets }); // seasons arrive oldest first
      }
      totals.set(row.name, t);
    })
  );
  const out = [];
  totals.forEach((t, name) => {
    if (t.cleanSheets > 0) out.push(entry(name, makeBadge("cleanSheets", { value: t.cleanSheets, bySeason: t.cleanSheetsBySeason })));
    [
      ["hatTricks", t.hatTricks, HAT_TRICK_TIERS],
      ["everPresent", t.matches, EVER_PRESENT_TIERS],
    ].forEach(([type, total, tiers]) => {
      const tier = tierFor(total, tiers);
      if (tier) out.push(entry(name, makeBadge(type, { rank: tier, value: total })));
    });
    // One goal-milestone badge: the highest 50G / 100G / ... the career total has reached (rank = milestone step).
    const milestone = goalMilestone(t.goals);
    if (milestone > 0) out.push(entry(name, makeBadge("goalMilestone", { rank: milestone / GOAL_MILESTONE_STEP, value: t.goals })));
  });
  return out;
};

/**
 * When a player first appears: "rookie" in the live season, "veteran" for anyone from the earliest
 * season on record who is still playing, "joined" for everyone in between.
 */
const joinedBadges = (seasons, liveSeason) => {
  if (seasons.length === 0) return [];
  const earliest = seasons[0][0];
  const latest = seasons[seasons.length - 1][0];
  const firstSeen = new Map();
  const playingInLatest = new Set();
  seasons.forEach(([season, rows]) =>
    rows.forEach((row) => {
      if (!row?.name || row.name === "Others" || !(Number(row.matches) > 0)) return;
      if (!firstSeen.has(row.name)) firstSeen.set(row.name, season);
      if (season === latest) playingInLatest.add(row.name);
    })
  );
  const out = [];
  firstSeen.forEach((season, name) => {
    if (season === earliest) {
      if (playingInLatest.has(name) && latest !== earliest) out.push(entry(name, makeBadge("joined", { season, value: "veteran" })));
      return;
    }
    const variant = liveSeason != null && season === String(liveSeason) ? "rookie" : "joined";
    out.push(entry(name, makeBadge("joined", { season, value: variant })));
  });
  return out;
};

export const buildStatsBadges = ({ seasonDataMap, liveSeason = null }) => {
  const seasons = seasonRows(seasonDataMap);
  return [...seasonBadges(seasons, liveSeason), ...careerBadges(seasons), ...joinedBadges(seasons, liveSeason)];
};
