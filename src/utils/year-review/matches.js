import { getPlayersFromAttendance, getWinningTeam, isTrackablePlayer, isValidTrackerMatch } from "../defender-stats.js";

/** Season data prepared for the Year in Review: valid matches only, in date order, with one record per player per match. */

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
export const MONTH_SHORT = MONTH_NAMES.map((name) => name.slice(0, 3));

const DAY_MS = 24 * 60 * 60 * 1000;
export const daysBetween = (fromTs, toTs) => Math.round((toTs - fromTs) / DAY_MS);

/**
 * { year, month (0-11), day, ts } from a match. Dates are written DD/MM/YYYY (the id is DD-MM-YYYY),
 * so they are read by hand: `new Date("03/01/2026")` would be 1 March, not 3 January.
 */
export const parseMatchDate = (match) => {
  for (const text of [match?.date, match?.id]) {
    const found = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(String(text ?? "").trim());
    if (!found) continue;
    const [day, month, year] = [Number(found[1]), Number(found[2]), Number(found[3])];
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return { year, month: month - 1, day, ts: Date.UTC(year, month - 1, day) };
  }
  return null;
};

/** "W", "D" or "L" for a team, or null when the match has no usable scoreline. */
const resultFor = (winner, team) => {
  if (!winner) return null;
  if (winner === "DRAW") return "D";
  return winner === team ? "W" : "L";
};

const prepareMatch = (raw, year) => {
  if (!isValidTrackerMatch(raw, year)) return null;
  const when = parseMatchDate(raw);
  if (!when || when.year !== Number(year)) return null;

  const scoreline = raw.scoreline && typeof raw.scoreline === "object" ? raw.scoreline : {};
  const scoreTeams = Object.keys(scoreline);
  const winner = getWinningTeam(scoreline);
  const players = getPlayersFromAttendance(raw.attendance)
    .filter((player) => isTrackablePlayer(player.name))
    .map((player) => {
      const other = scoreTeams.find((team) => team !== player.team);
      const known = scoreTeams.length === 2 && scoreTeams.includes(player.team);
      return {
        name: String(player.name).trim(),
        team: player.team,
        goals: Number(player.goals) || 0,
        ownGoals: Number(player.ownGoals) || 0,
        cleanSheet: Boolean(player.cleanSheet),
        position: String(player.position ?? "").toUpperCase().trim(),
        rotatedGoalie: Boolean(player.rotatedGoalie),
        result: known ? resultFor(winner, player.team) : null,
        goalsFor: known ? Number(scoreline[player.team]) || 0 : null,
        goalsAgainst: known ? Number(scoreline[other]) || 0 : null,
      };
    });
  if (players.length === 0) return null;

  return {
    id: raw.id,
    ts: when.ts,
    month: when.month,
    dayType: String(raw.day).toLowerCase() === "weekend" ? "weekend" : "midweek",
    isFullHouse: Boolean(raw.isFullHouse),
    scoreline,
    totalGoals: scoreTeams.length ? scoreTeams.reduce((sum, team) => sum + (Number(scoreline[team]) || 0), 0) : players.reduce((sum, p) => sum + p.goals, 0),
    players,
  };
};

/**
 * { year, matches, monthGames[12], inProgress }. `matches` are the played, non-cancelled,
 * non-tournament matches with at least one trackable player, oldest first. `inProgress` is true
 * while the year has not ended yet (relative to `today`).
 */
export const prepareSeason = (rawMatches, year, today = new Date()) => {
  const matches = (rawMatches ?? [])
    .map((raw) => prepareMatch(raw, year))
    .filter(Boolean)
    .sort((a, b) => a.ts - b.ts || String(a.id).localeCompare(String(b.id)));
  const monthGames = Array.from({ length: 12 }, () => 0);
  matches.forEach((match) => {
    monthGames[match.month] += 1;
  });
  const now = new Date(today);
  const inProgress = now.getUTCFullYear() < Number(year) || (now.getUTCFullYear() === Number(year) && now.getUTCMonth() < 11);
  return { year: Number(year), matches, monthGames, inProgress };
};
