import { getPlayersFromAttendance, isTrackablePlayer } from "../defender-stats.js";
import { normalizeName } from "../member-match.js";
import { MONTH_NAMES, MONTH_SHORT, parseMatchDate } from "../year-review/matches.js";
import { entry, makeBadge } from "./rank.js";
import { MATCH_HERO_MIN_GOALS, SCORER_MONTH_MIN_GOALS, SCORER_WEEK_MIN_GOALS } from "./badge-rules.js";

/**
 * "Top scorer of the month", "Top scorer of the week" and "Match day hero". Each is a career count:
 * a player gets one badge per type with the number of times they won it (summed over the seasons
 * given, with the split per season), shown as "×5".
 *
 * A month or week is won by the player with the most goals in it, if that is at least the minimum
 * in badge-rules.js; ties share it. Only months and weeks that have finished count, so nobody holds
 * a badge that could still be overtaken. A match day hero is the top scorer of a single match (at
 * least the minimum; ties share). Own goals are ignored. Tournaments and cancelled matches do not
 * count. Weeks run Monday to Sunday.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export const SCORER_PERIOD_TYPES = ["monthlyTopScorer", "weeklyTopScorer", "matchDayHero"];
export const SCORER_PERIOD_MIN = {
  monthlyTopScorer: SCORER_MONTH_MIN_GOALS,
  weeklyTopScorer: SCORER_WEEK_MIN_GOALS,
  matchDayHero: MATCH_HERO_MIN_GOALS,
};

const dayNumber = (ts) => Math.floor(ts / DAY_MS);
/** The Monday of the week containing `ts`, as a day number. */
const weekStartDay = (ts) => dayNumber(ts) - ((new Date(ts).getUTCDay() + 6) % 7);
const todayStart = (today) => {
  const date = new Date(today);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
};

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const shortDate = (ts, withYear) => {
  const date = new Date(ts);
  return `${date.getUTCDate()} ${MONTH_SHORT[date.getUTCMonth()]}${withYear ? ` ${date.getUTCFullYear()}` : ""}`;
};
const monthLabel = ({ year, month }) => `${MONTH_NAMES[month]} ${year}`;
/** "30 Mar – 5 Apr 2026" (the year on both ends when the week crosses New Year). */
const weekLabel = (start) => {
  const from = start * DAY_MS;
  const to = (start + 6) * DAY_MS;
  const crosses = new Date(from).getUTCFullYear() !== new Date(to).getUTCFullYear();
  return `${shortDate(from, crosses)} – ${shortDate(to, true)}`;
};
const matchLabel = (ts) => `${WEEKDAY_SHORT[new Date(ts).getUTCDay()]} ${shortDate(ts, true)}`;

/** "W 5–3" for a team, from the match's own scoreline; null when the team is not one of its two sides. */
const resultText = (scoreline, team) => {
  const teams = scoreline && typeof scoreline === "object" ? Object.keys(scoreline) : [];
  if (teams.length !== 2 || !teams.includes(team)) return null;
  const mine = Number(scoreline[team]);
  const theirs = Number(scoreline[teams.find((t) => t !== team)]);
  if (!Number.isFinite(mine) || !Number.isFinite(theirs)) return null;
  return `${mine > theirs ? "W" : mine < theirs ? "L" : "D"} ${mine}–${theirs}`;
};

/** Every countable match from every season as { when, goals: Map(player key -> goals), teams: Map(key -> team), scoreline }, plus the names as written. */
const scoringMatches = (matchesBySeason) => {
  const names = new Map(); // player key -> first spelling
  const out = [];
  Object.values(matchesBySeason ?? {}).forEach((matches) =>
    (matches ?? []).forEach((match) => {
      if (!match?.matchPlayed || match.matchCancelled || match.isTournament) return;
      const when = parseMatchDate(match);
      if (!when) return;
      const goals = new Map();
      const teams = new Map();
      getPlayersFromAttendance(match.attendance).forEach((player) => {
        const scored = Number(player.goals) || 0;
        if (scored <= 0 || !isTrackablePlayer(player.name)) return;
        const key = normalizeName(player.name);
        if (!names.has(key)) names.set(key, String(player.name).trim());
        goals.set(key, (goals.get(key) ?? 0) + scored);
        teams.set(key, player.team);
      });
      out.push({ when, goals, teams, scoreline: match.scoreline });
    })
  );
  return { matches: out, names };
};

/** Keys of the players on top of `totals` (a Map key -> goals), if the top is at least `min`; ties all win. */
const winnersOf = (totals, min) => {
  let best = 0;
  totals.forEach((goals) => {
    if (goals > best) best = goals;
  });
  return best >= min ? [...totals].filter(([, goals]) => goals === best).map(([key]) => key) : [];
};

const addTotals = (into, from) => from.forEach((goals, key) => into.set(key, (into.get(key) ?? 0) + goals));

/** Months and weeks with the goals each player scored in them. */
const groupByPeriod = (matches) => {
  const months = new Map();
  const weeks = new Map();
  matches.forEach(({ when, goals }) => {
    const monthKey = `${when.year}-${when.month}`;
    if (!months.has(monthKey)) months.set(monthKey, { year: when.year, month: when.month, totals: new Map() });
    addTotals(months.get(monthKey).totals, goals);
    const start = weekStartDay(when.ts);
    if (!weeks.has(start)) weeks.set(start, { start, totals: new Map() });
    addTotals(weeks.get(start).totals, goals);
  });
  return { months: [...months.values()], weeks: [...weeks.values()] };
};

/**
 * One badge per player per type: `value` is the number of wins, `bySeason` the split, and `wins` the
 * list itself (newest first) for the modal behind the badge:
 * { season, label, goals, shared, result? } (`shared`: someone else won the same period too).
 */
export const buildScorerPeriodBadges = ({ matchesBySeason, today = new Date() }) => {
  const { matches, names } = scoringMatches(matchesBySeason);
  const now = todayStart(today);
  const wins = new Map(SCORER_PERIOD_TYPES.map((type) => [type, new Map()])); // type -> key -> [win]

  const award = (type, totals, min, { ts, season, label, result }) => {
    const winners = winnersOf(totals, min);
    winners.forEach((key) => {
      const perType = wins.get(type);
      if (!perType.has(key)) perType.set(key, []);
      perType.get(key).push({ ts, season: String(season), label, goals: totals.get(key), shared: winners.length > 1, result: result?.(key) ?? null });
    });
  };

  matches.forEach(({ when, goals, teams, scoreline }) =>
    award("matchDayHero", goals, MATCH_HERO_MIN_GOALS, {
      ts: when.ts,
      season: when.year,
      label: matchLabel(when.ts),
      result: (key) => resultText(scoreline, teams.get(key)),
    })
  );

  const { months, weeks } = groupByPeriod(matches);
  months
    .filter((period) => Date.UTC(period.year, period.month + 1, 1) <= now)
    .forEach((period) =>
      award("monthlyTopScorer", period.totals, SCORER_MONTH_MIN_GOALS, {
        ts: Date.UTC(period.year, period.month, 1),
        season: period.year,
        label: monthLabel(period),
      })
    );
  weeks
    .filter((period) => (period.start + 7) * DAY_MS <= now)
    .forEach((period) =>
      award("weeklyTopScorer", period.totals, SCORER_WEEK_MIN_GOALS, {
        ts: period.start * DAY_MS,
        season: new Date(period.start * DAY_MS).getUTCFullYear(),
        label: weekLabel(period.start),
      })
    );

  const out = [];
  wins.forEach((perType, type) =>
    perType.forEach((list, key) => {
      const sorted = [...list].sort((a, b) => b.ts - a.ts).map((win) => ({ season: win.season, label: win.label, goals: win.goals, shared: win.shared, result: win.result }));
      const bySeason = new Map();
      sorted.forEach((win) => bySeason.set(win.season, (bySeason.get(win.season) ?? 0) + 1));
      const split = [...bySeason].map(([season, count]) => ({ season, count })).sort((a, b) => Number(b.season) - Number(a.season));
      out.push(entry(names.get(key), makeBadge(type, { value: sorted.length, bySeason: split, wins: sorted })));
    })
  );
  return out;
};

/**
 * The race in progress for the period that contains `today`: goals scored so far by each player,
 * best first. `type` is monthlyTopScorer or weeklyTopScorer. Empty when nothing has been played yet
 * in that month or week.
 */
export const currentRace = ({ matchesBySeason, type, today = new Date() }) => {
  const { matches, names } = scoringMatches(matchesBySeason);
  const date = new Date(today);
  const now = todayStart(date);
  const inPeriod = ({ when }) =>
    type === "weeklyTopScorer"
      ? weekStartDay(when.ts) === weekStartDay(now)
      : when.year === date.getUTCFullYear() && when.month === date.getUTCMonth();
  const totals = new Map();
  matches.filter(inPeriod).forEach(({ goals }) => addTotals(totals, goals));
  return [...totals]
    .map(([key, goals]) => ({ key, name: names.get(key), goals }))
    .sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name));
};

/** The most goals `key` (a normalised name) scored in a single match of `season`, or 0. */
export const bestMatchGoals = ({ matchesBySeason, key, season }) =>
  Math.max(0, ...scoringMatches({ [season]: matchesBySeason?.[season] }).matches.map(({ goals }) => goals.get(key) ?? 0));
