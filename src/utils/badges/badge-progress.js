import { normalizeName } from "../member-match.js";
import { photoFromRow, profileCompletion, rowToProfile } from "../member-profile.js";
import { BADGE_TYPES, describeBadge } from "./badge-types.js";
import {
  ATTENDANCE_BADGE_TOP,
  GOAL_MILESTONE_STEP,
  goalMilestone,
  EVER_PRESENT_TIERS,
  HAT_TRICK_TIERS,
  IRON_MAN_MIN_SEASON_GAMES,
  IRON_MAN_MIN_SHARE,
  PICK_BADGE_MIN_VOTES,
  RATE_BADGE_MIN_MATCHES,
  SCORER_BADGE_TOP,
  STREAK_BADGE_MIN_WEEKS,
} from "./badge-rules.js";
import { longestWeekStreaks } from "./match-badges.js";
import { SCORER_PERIOD_MIN, bestMatchGoals, currentRace } from "./scorer-badges.js";
import { PICK_BADGE_BY_TYPE, PICK_BADGES, pickCounts } from "./pick-badges.js";
import { rankRows, round3 } from "./rank.js";

/**
 * The Badge Library: every badge type, how to earn it, and (for a signed-in member) how far along
 * they are. Pure functions: the page feeds in data it already loaded.
 *
 * A progress object is { ratio 0..1, label ("12 / 20 matches"), message, done }, or null when there
 * is nothing to track (awarded badges, or ones worked out from match sheets with no simple counter).
 */

/** Badge types per section, in display order. */
export const LIBRARY_SECTIONS = [
  { id: "rating", title: "Rating", blurb: "Rate your teammates to build the FIFA cards.", types: ["ratedCount", "topRater"] },
  { id: "goals", title: "Goals", blurb: "Scoring badges.", types: ["topScorer", "monthlyTopScorer", "weeklyTopScorer", "matchDayHero", "efficiency", "hatTricks", "goalMilestone"] },
  {
    id: "playing",
    title: "Playing time",
    blurb: "Turn up, week after week.",
    types: ["attendance", "ironMan", "midweek", "weekend", "streak", "everPresent"],
  },
  { id: "winning", title: "Winning and defending", blurb: "Results and clean defending.", types: ["winner", "defender", "cleanSheets"] },
  { id: "versatility", title: "Versatility", blurb: "Play anywhere.", types: ["utility", "allRounder"] },
  { id: "community", title: "Profile and community", blurb: "Be part of the squad.", types: ["profileComplete", ...PICK_BADGES.map((badge) => badge.type), "joined"] },
  { id: "recognition", title: "Recognition", blurb: "Given by the group.", types: ["hallOfFame", "ballonDor"] },
  { id: "miscellaneous", title: "Miscellaneous", blurb: "The odd ones out.", types: ["ownGoals"] },
];

/** Badges that add up every time you win one: the library shows how many times and in which seasons. */
const COUNT_TYPES = new Set(["monthlyTopScorer", "weeklyTopScorer", "matchDayHero"]);
/** Badges that are about one season and so only have a live race while a season is being played. */
const SEASON_TYPES = new Set(["topScorer", "attendance", "efficiency", "winner", "ironMan", "midweek", "weekend", "streak"]);
/** Types with no counter to show: decided by the group, or worked out from the match sheets. */
const AWARDED = new Set(["hallOfFame", "ballonDor"]);
const AUTOMATIC_NOTE = {
  joined: "Comes automatically with your first season.",
  ownGoals: "Nobody is chasing this one. It is simply recorded.",
  defender: "Worked out automatically from the match sheets.",
  utility: "Worked out automatically from the match sheets.",
  allRounder: "Worked out automatically from the match sheets.",
};

const fmtInt = (n) => String(Math.round(Number(n) || 0));
/** "goals" -> "goal" for a count of one. */
const unitFor = (n, unit) => (Number(n) === 1 ? unit.replace(/^(\S+?)s\b/, "$1") : unit);
const pctText = (v) => `${Math.round(v * 1000) / 10}%`;

const make = (current, target, unit, message, { done = false, format = fmtInt } = {}) => ({
  ratio: target > 0 ? Math.min(1, Math.max(0, current / target)) : 0,
  label: done ? "" : `${format(current)} / ${format(target)} ${unit}`.trim(),
  message,
  done,
});
const message = (text) => ({ ratio: 0, label: "", message: text, done: false });

const findByName = (rows, key) => (rows ?? []).find((row) => normalizeName(row?.name) === key) ?? null;

/** Place in a season ranking: say where you are, or how far you are from the cut-off. */
const rankProgress = ({ rows, key, getValue, top, minValue = 1, unit }) => {
  const ranked = rankRows(rows, getValue, { minValue });
  const me = ranked.find((row) => normalizeName(row.name) === key);
  if (me && me.rank <= top) {
    return make(me.value, me.value, unit, top === 1 ? `You are leading with ${fmtInt(me.value)} ${unit}.` : `You are #${me.rank} with ${fmtInt(me.value)} ${unit}.`, { done: true });
  }
  const mine = findByName(rows, key);
  const value = Number(mine ? getValue(mine) : 0) || 0;
  const cutoff = ranked.filter((row) => row.rank <= top).pop();
  if (!cutoff) return make(value, minValue, unit, `Nobody is on the board yet. Be the first to ${minValue} ${unitFor(minValue, unit)}.`);
  const gap = cutoff.value - value;
  return make(value, cutoff.value, unit, `${fmtInt(gap)} more ${unitFor(gap, unit)} to ${top === 1 ? "match the leader" : `reach the top ${top}`}.`);
};

/** Next tier above a career total, or "top tier reached". */
const tierProgress = (total, tiersBestFirst, unit) => {
  const next = [...tiersBestFirst].reverse().find((tier) => tier > total);
  if (!next) return make(total, total, unit, `Top tier reached with ${fmtInt(total)} ${unit}.`, { done: true });
  return make(total, next, unit, `${fmtInt(next - total)} more ${unitFor(next - total, unit)} to reach the next tier.`);
};

/** Win rate and goals per match: you must have played enough matches, then it is a race to the best rate. */
const rateProgress = ({ rows, key, getValue, format }) => {
  const mine = findByName(rows, key);
  const played = Number(mine?.matches) || 0;
  if (played < RATE_BADGE_MIN_MATCHES) {
    return make(played, RATE_BADGE_MIN_MATCHES, "matches", `Play ${RATE_BADGE_MIN_MATCHES - played} more ${unitFor(RATE_BADGE_MIN_MATCHES - played, "matches")} to qualify.`);
  }
  const ranked = rankRows(
    (rows ?? []).filter((row) => Number(row.matches) >= RATE_BADGE_MIN_MATCHES),
    getValue,
    { minValue: 0.001 }
  );
  const leader = ranked[0];
  const me = ranked.find((row) => normalizeName(row.name) === key);
  if (!leader) return message("Nobody has qualified yet.");
  if (me?.rank === 1) return make(me.value, me.value, "", `You are leading on ${format(me.value)}.`, { done: true });
  const value = me?.value ?? 0;
  return make(value, leader.value, "", `The leader is on ${format(leader.value)} and you are on ${format(value)}.`, { format });
};

const ironManProgress = ({ file, key }) => {
  const seasonGames = Number(file?.summary?.totalGames) || 0;
  if (seasonGames < IRON_MAN_MIN_SEASON_GAMES) return message(`Counted once the season has ${IRON_MAN_MIN_SEASON_GAMES} games on record.`);
  const mine = findByName(file?.players, key);
  const played = Number(mine?.totalGames) || 0;
  const need = Math.ceil(seasonGames * IRON_MAN_MIN_SHARE);
  if (played >= need) return make(played, played, "games", `You have played ${pctText(Math.min(1, played / seasonGames))} of this season's games.`, { done: true });
  return make(played, need, "games", `${need - played} more of the ${seasonGames} games so far to reach ${pctText(IRON_MAN_MIN_SHARE)}.`);
};

const streakProgress = ({ matches, key }) => {
  const rows = [...longestWeekStreaks(matches)].map(([name, weeks]) => ({ name, weeks }));
  return rankProgress({ rows, key, getValue: (r) => r.weeks, top: 1, minValue: STREAK_BADGE_MIN_WEEKS, unit: "weeks in a row" });
};

const ratingProgress = (type, ctx) => {
  if (!ctx.ratingEnabled) return null;
  const counts = (ctx.raterCounts ?? []).map((row) => ({ key: normalizeName(row?.player_name), rated: Number(row?.rated) || 0 }));
  const mine = counts.find((row) => row.key === ctx.key)?.rated ?? 0;
  const top = Math.max(0, ...counts.map((row) => row.rated));
  if (type === "ratedCount") {
    return mine > 0
      ? make(mine, mine, "players rated", `You have rated ${mine}. Every extra player you rate adds one.`, { done: true })
      : make(0, 1, "players rated", "Rate a teammate to earn it.");
  }
  if (top === 0) return make(0, 1, "players rated", "Nobody has rated yet. Be the first and take the top spot.");
  if (mine >= top) return make(mine, mine, "players rated", "You are the Top rater. Keep rating to stay ahead!", { done: true });
  return make(mine, top, "players rated", `${top - mine} more to share the top spot (the leader has rated ${top}).`);
};

const seasonProgress = (type, ctx) => {
  const rows = ctx.seasonDataMap?.[ctx.season] ?? [];
  const attendance = ctx.attendanceBySeason?.[ctx.season];
  const { key } = ctx;
  switch (type) {
    case "topScorer":
      return rankProgress({ rows, key, getValue: (r) => r.goals, top: SCORER_BADGE_TOP, unit: "goals" });
    case "attendance":
      return rankProgress({ rows, key, getValue: (r) => r.matches, top: ATTENDANCE_BADGE_TOP, unit: "games" });
    case "efficiency":
      return rateProgress({ rows, key, getValue: (r) => round3(r.goals / r.matches), format: (v) => Number(v).toFixed(2) });
    case "winner":
      return rateProgress({ rows, key, getValue: (r) => round3(r.wins / r.matches), format: pctText });
    case "ironMan":
      return attendance ? ironManProgress({ file: attendance, key }) : null;
    case "midweek":
    case "weekend": {
      if (!attendance) return null;
      const field = type === "midweek" ? "midweekGames" : "weekendGames";
      return rankProgress({ rows: attendance.players, key, getValue: (p) => p[field], top: 1, unit: "games" });
    }
    case "streak": {
      const matches = ctx.matchesBySeason?.[ctx.season];
      return matches && ctx.lineupSeasons?.includes(String(ctx.season)) ? streakProgress({ matches, key }) : null;
    }
    default:
      return null;
  }
};

const PERIOD_NAME = { monthlyTopScorer: "month", weeklyTopScorer: "week" };

/**
 * Top scorer of the month / week: the race in the current month or week (the leader, and what it
 * takes to lead). Match day hero: your best single match this season against the goals needed.
 * The count of wins so far comes first when there is one.
 */
const periodProgress = (type, ctx) => {
  const won = (ctx.earnedBadges ?? []).find((badge) => badge.type === type)?.value ?? 0;
  const lead = won > 0 ? `You have won this ${won} ${won === 1 ? "time" : "times"}. ` : "";
  const min = SCORER_PERIOD_MIN[type];
  const today = ctx.today ?? new Date();

  if (type === "matchDayHero") {
    if (ctx.season == null) return message(`${lead}Score ${min}+ goals in a match, more than anyone else in it. The race opens with the ${ctx.nextSeason ?? "next"} season's first game.`);
    const best = bestMatchGoals({ matchesBySeason: ctx.matchesBySeason, key: ctx.key, season: ctx.season });
    return make(best, min, "goals in a match", `${lead}Score ${min}+ goals in one match, more than anyone else in it. Your best this season: ${best}.`, { done: best >= min });
  }

  if (ctx.season == null) return message(`${lead}The race opens with the ${ctx.nextSeason ?? "next"} season's first game.`);
  const rows = currentRace({ matchesBySeason: ctx.matchesBySeason, type, today });
  const period = PERIOD_NAME[type];
  if (rows.length === 0) return message(`${lead}No goals yet this ${period}. Score ${min}+ and finish top to win it.`);
  const mine = rows.find((row) => normalizeName(row.name) === ctx.key)?.goals ?? 0;
  const leader = rows[0];
  if (mine > 0 && mine === leader.goals && mine >= min) {
    return make(mine, mine, "goals", `${lead}You are leading this ${period} with ${mine}. Hold on until it ends.`, { done: true });
  }
  if (leader.goals < min) {
    return make(mine, min, "goals", `${lead}Nobody has reached ${min} yet. ${min - mine} more ${unitFor(min - mine, "goals")} to lead this ${period}.`);
  }
  return make(mine, leader.goals, "goals", `${lead}${leader.goals - mine} more ${unitFor(leader.goals - mine, "goals")} to match the leader (${leader.name} has ${leader.goals}).`);
};

const careerTotal = (seasonDataMap, key, field) =>
  Object.values(seasonDataMap ?? {}).reduce((sum, rows) => sum + (Number(findByName(rows, key)?.[field]) || 0), 0);

/** Progress for a teammate-pick badge: picks you have against the most picks anyone has (or the minimum). */
const pickProgress = ({ column, ask }, ctx) => {
  const roster = [...(ctx.rosterNames ?? []), ...(ctx.profileRows ?? []).map((row) => row?.player_name)];
  const picks = pickCounts(ctx.profileRows, column, roster);
  const mine = picks.get(ctx.key)?.count ?? 0;
  const top = Math.max(0, ...[...picks.values()].map((v) => v.count));
  const target = Math.max(PICK_BADGE_MIN_VOTES, top);
  if (mine >= target) return make(mine, mine, "picks", `${mine} teammates picked you.`, { done: true });
  return make(mine, target, "picks", `Be the teammate others name as ${ask}.`);
};

/** Progress for one badge type, or null. `ctx.key` is the normalised member name (null for guests). */
export const progressFor = (type, ctx) => {
  if (!ctx.key || AWARDED.has(type) || AUTOMATIC_NOTE[type]) return null;
  if (type === "ratedCount" || type === "topRater") return ratingProgress(type, ctx);
  if (COUNT_TYPES.has(type)) return periodProgress(type, ctx);
  if (SEASON_TYPES.has(type)) {
    return ctx.season == null
      ? message(`The ${ctx.nextSeason ?? "next"} season race opens with its first game.`)
      : seasonProgress(type, ctx);
  }
  if (PICK_BADGE_BY_TYPE[type]) return pickProgress(PICK_BADGE_BY_TYPE[type], ctx);
  switch (type) {
    case "hatTricks":
      return tierProgress(careerTotal(ctx.seasonDataMap, ctx.key, "hatTricks"), HAT_TRICK_TIERS, "hat-tricks");
    case "goalMilestone": {
      const total = careerTotal(ctx.seasonDataMap, ctx.key, "goals");
      const next = goalMilestone(total) + GOAL_MILESTONE_STEP;
      return make(total, next, "goals", `${fmtInt(next - total)} more ${unitFor(next - total, "goals")} to reach ${next}G.`);
    }
    case "everPresent":
      return tierProgress(careerTotal(ctx.seasonDataMap, ctx.key, "matches"), EVER_PRESENT_TIERS, "games");
    case "cleanSheets": {
      const total = careerTotal(ctx.seasonDataMap, ctx.key, "cleanSheets");
      return total > 0
        ? make(total, total, "clean sheets", `You have ${total} career clean ${total === 1 ? "sheet" : "sheets"}. Every extra one adds to the count.`, { done: true })
        : make(0, 1, "clean sheets", "Keep a clean sheet to earn it.");
    }
    case "profileComplete": {
      const row = (ctx.profileRows ?? []).find((r) => normalizeName(r?.player_name) === ctx.key);
      const { filled, total, complete } = profileCompletion(rowToProfile(row), photoFromRow(row));
      return complete
        ? make(total, total, "steps", "Every question answered and your own photo added.", { done: true })
        : make(filled, total, "steps", `${total - filled} more ${total - filled === 1 ? "step" : "steps"} on My Profile (questions and your own photo).`);
    }
    default:
      return null;
  }
};

/**
 * The library, section by section. ctx: { playerName (null for guests), earnedBadges, seasonDataMap,
 * season (the season being played, or null when none is), nextSeason, attendanceBySeason,
 * matchesBySeason, lineupSeasons, profileRows, raterCounts, ratingEnabled }.
 * Sections whose badges are all hidden (rating switched off) are left out.
 */
export const buildBadgeLibrary = (ctx) => {
  const key = ctx.playerName ? normalizeName(ctx.playerName) : null;
  const full = { ...ctx, key };
  const earnedBy = (type) => (ctx.earnedBadges ?? []).filter((badge) => badge.type === type);
  return LIBRARY_SECTIONS.map((section) => ({
    ...section,
    badges: section.types
      .filter((type) => BADGE_TYPES[type] && (ctx.ratingEnabled || (type !== "ratedCount" && type !== "topRater")))
      .map((type) => {
        const earned = earnedBy(type);
        return {
          type,
          icon: BADGE_TYPES[type].icon,
          title: BADGE_TYPES[type].title,
          howToEarn: BADGE_TYPES[type].howToEarn,
          awarded: AWARDED.has(type),
          note: AUTOMATIC_NOTE[type] ?? null,
          earned,
          earnedText: earned.map(describeBadge),
          // How many times a count badge has been won, and in which seasons.
          count: COUNT_TYPES.has(type) && earned[0] ? { total: earned[0].value, bySeason: earned[0].bySeason ?? [] } : null,
          progress: progressFor(type, full),
        };
      }),
  })).filter((section) => section.badges.length > 0);
};

