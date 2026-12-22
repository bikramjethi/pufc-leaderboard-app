import { isDefenderPosition } from "../defender-stats.js";
import { normalizeName } from "../member-match.js";
import { daysBetween } from "./matches.js";

/** Everything the Year in Review needs to know about one player in one prepared season. */

const MIN_GAP_MATCHES = 4; // matches missed in a row before a return counts as a comeback

const zeros = () => Array.from({ length: 12 }, () => 0);

/** The longest run of `true` in a list: { length, start, end } (indexes), or length 0. */
export const longestRun = (flags) => {
  let best = { length: 0, start: -1, end: -1 };
  let start = -1;
  flags.forEach((flag, index) => {
    if (!flag) {
      start = -1;
      return;
    }
    if (start === -1) start = index;
    const length = index - start + 1;
    if (length > best.length) best = { length, start, end: index };
  });
  return best;
};

/** The longest stretch of group matches missed between two appearances, with the match played on return. */
const biggestBreak = (season, attended, gameByIndex) => {
  let best = null;
  let lastSeen = -1;
  attended.forEach((didPlay, index) => {
    if (!didPlay) return;
    const missed = lastSeen === -1 ? 0 : index - lastSeen - 1;
    if (missed >= MIN_GAP_MATCHES && (!best || missed > best.missed)) {
      const back = gameByIndex.get(index);
      best = { missed, weeks: Math.max(1, Math.round(daysBetween(season.matches[lastSeen].ts, season.matches[index].ts) / 7)), comeback: back };
    }
    lastSeen = index;
  });
  return best;
};

// Counts one more game with `key`; `hit` is whatever is being tallied (a win with a teammate, a loss to an opponent).
const bump = (map, key, hit) => {
  const row = map.get(key) ?? { name: key, games: 0, wins: 0 };
  row.games += 1;
  if (hit) row.wins += 1;
  map.set(key, row);
};

/** Stats for `memberName`, or null when they played no valid match this season. */
export const computePlayerYear = (season, memberName) => {
  const key = normalizeName(memberName);
  if (!key) return null;

  const attended = season.matches.map(() => false);
  const gameByIndex = new Map();
  const games = [];
  const teammates = new Map();
  const opponents = new Map();

  season.matches.forEach((match, index) => {
    const me = match.players.find((player) => normalizeName(player.name) === key);
    if (!me) return;
    attended[index] = true;
    const game = {
      index,
      id: match.id,
      ts: match.ts,
      month: match.month,
      dayType: match.dayType,
      isFullHouse: match.isFullHouse,
      scoreline: match.scoreline,
      totalGoals: match.totalGoals,
      team: me.team,
      position: me.position,
      goals: me.goals,
      ownGoals: me.ownGoals,
      cleanSheet: me.cleanSheet,
      rotatedGoalie: me.rotatedGoalie,
      result: me.result,
      goalsFor: me.goalsFor,
      goalsAgainst: me.goalsAgainst,
    };
    games.push(game);
    gameByIndex.set(index, game);
    match.players.forEach((other) => {
      if (other === me || normalizeName(other.name) === key) return;
      if (other.team === me.team) bump(teammates, other.name, me.result === "W");
      else bump(opponents, other.name, me.result === "L");
    });
  });

  if (games.length === 0) return null;

  const played = zeros();
  const goalsByMonth = zeros();
  const cleanSheetsByMonth = zeros();
  const positions = new Map();
  const count = (result) => games.filter((game) => game.result === result).length;
  let weekendGames = 0;
  games.forEach((game) => {
    played[game.month] += 1;
    goalsByMonth[game.month] += game.goals;
    cleanSheetsByMonth[game.month] += game.cleanSheet ? 1 : 0;
    if (game.dayType === "weekend") weekendGames += 1;
    if (game.position) positions.set(game.position, (positions.get(game.position) ?? 0) + 1);
  });

  const wins = count("W");
  const draws = count("D");
  const losses = count("L");
  const rated = wins + draws + losses;
  const goals = games.reduce((sum, game) => sum + game.goals, 0);
  const defenceGames = games.filter((game) => isDefenderPosition(game.position)).length;
  const conceded = games.filter((game) => isDefenderPosition(game.position) && game.goalsAgainst !== null);
  // Most goals in one match; on a tie the latest one.
  const bestMatch = games.reduce((best, game) => (game.goals > 0 && (!best || game.goals >= best.goals) ? game : best), null);
  // Biggest win and heaviest defeat by goal margin (only matches with a usable scoreline). On a tie the
  // game with more goals for the win / against for the defeat, then the later one.
  const margin = (game) => game.goalsFor - game.goalsAgainst;
  const biggestWin = games
    .filter((game) => game.result === "W" && game.goalsFor !== null)
    .reduce((best, game) => (!best || margin(game) > margin(best) || (margin(game) === margin(best) && game.goalsFor >= best.goalsFor) ? game : best), null);
  const heaviestLoss = games
    .filter((game) => game.result === "L" && game.goalsFor !== null)
    .reduce((best, game) => (!best || margin(game) < margin(best) || (margin(game) === margin(best) && game.goalsAgainst >= best.goalsAgainst) ? game : best), null);
  const topPosition = [...positions.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] ?? null;

  const byWins = (a, b) => b.wins - a.wins || b.wins / b.games - a.wins / a.games || a.name.localeCompare(b.name);

  return {
    name: String(memberName).trim(),
    games: games.length,
    attendanceRate: games.length / season.matches.length,
    wins,
    draws,
    losses,
    winRate: rated ? wins / rated : null,
    ratedGames: rated,
    goals,
    goalsPerGame: goals / games.length,
    ownGoals: games.reduce((sum, game) => sum + game.ownGoals, 0),
    hatTricks: games.filter((game) => game.goals >= 3).length,
    cleanSheets: games.filter((game) => game.cleanSheet).length,
    defenceGames,
    avgConceded: conceded.length ? conceded.reduce((sum, game) => sum + game.goalsAgainst, 0) / conceded.length : null,
    isDefender: defenceGames >= Math.max(5, games.length * 0.4),
    weekendGames,
    midweekGames: games.length - weekendGames,
    fullHouseGames: games.filter((game) => game.isFullHouse).length,
    monthly: { played, goals: goalsByMonth, cleanSheets: cleanSheetsByMonth },
    positions: [...positions.entries()].map(([position, total]) => ({ position, games: total })).sort((a, b) => b.games - a.games),
    topPosition: topPosition ? { position: topPosition[0], games: topPosition[1] } : null,
    firstGame: games[0],
    lastGame: games[games.length - 1],
    firstGoalGame: games.find((game) => game.goals > 0) ?? null,
    firstOwnGoalGame: games.find((game) => game.ownGoals > 0) ?? null,
    bestMatch,
    biggestWin,
    heaviestLoss,
    gameList: games,
    streaks: {
      attendance: longestRun(attended),
      scoring: longestRun(games.map((game) => game.goals > 0)),
      winning: longestRun(games.map((game) => game.result === "W")),
      unbeaten: longestRun(games.map((game) => game.result === "W" || game.result === "D")),
    },
    biggestBreak: biggestBreak(season, attended, gameByIndex),
    partners: [...teammates.values()].filter((row) => row.games >= 4 && row.wins >= 3).sort(byWins).slice(0, 3),
    nemeses: [...opponents.values()]
      .map((row) => ({ name: row.name, games: row.games, losses: row.wins }))
      .filter((row) => row.games >= 4 && row.losses >= 3)
      .sort((a, b) => b.losses - a.losses || b.losses / b.games - a.losses / a.games || a.name.localeCompare(b.name))
      .slice(0, 3),
  };
};
