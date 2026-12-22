import { normalizeName } from "../member-match.js";
import { computePlayerYear } from "./player-year.js";

/** The whole squad for one prepared season: every player's year, totals, and where a player ranks. */

/** Where `key` stands among `rows` ({ key, value }): { rank, of, percentile } or null when absent. */
const standing = (rows, key) => {
  const mine = rows.find((row) => row.key === key);
  if (!mine) return null;
  const higher = rows.filter((row) => row.value > mine.value).length;
  const lower = rows.filter((row) => row.value < mine.value).length;
  return {
    rank: higher + 1,
    of: rows.length,
    // Share of the other players this one is ahead of, 0-100.
    percentile: rows.length > 1 ? Math.round((lower / (rows.length - 1)) * 100) : 100,
  };
};

export const computeSquad = (season) => {
  const names = new Map(); // normalized name -> first spelling seen
  season.matches.forEach((match) =>
    match.players.forEach((player) => {
      const key = normalizeName(player.name);
      if (!names.has(key)) names.set(key, player.name);
    })
  );

  const players = new Map();
  names.forEach((name, key) => {
    const year = computePlayerYear(season, name);
    if (year) players.set(key, year);
  });
  const all = [...players.values()];

  const topScorers = all
    .filter((player) => player.goals > 0)
    .sort((a, b) => b.goals - a.goals || a.games - b.games || a.name.localeCompare(b.name))
    .slice(0, 5)
    .map((player) => ({ name: player.name, goals: player.goals }));

  // The match with the most goals; the latest one on a tie.
  const matchOfYear = season.matches.reduce((best, match) => (!best || match.totalGoals >= best.totalGoals ? match : best), null);

  const rates = all
    .filter((player) => player.winRate !== null && player.ratedGames >= 8)
    .map((player) => player.winRate)
    .sort((a, b) => a - b);
  const medianWinRate = rates.length ? rates[Math.floor(rates.length / 2)] : null;

  return {
    players,
    size: all.length,
    totals: {
      matches: season.matches.length,
      goals: all.reduce((sum, player) => sum + player.goals, 0),
      hatTricks: all.reduce((sum, player) => sum + player.hatTricks, 0),
      appearances: all.reduce((sum, player) => sum + player.games, 0),
    },
    topScorers,
    matchOfYear,
    medianWinRate,
    get: (memberName) => players.get(normalizeName(memberName)) ?? null,
    /** Where `memberName` stands on `valueOf(player)` among everyone who has a value (null/undefined is left out). */
    standing: (memberName, valueOf) =>
      standing(
        all.map((player) => ({ key: normalizeName(player.name), value: valueOf(player) })).filter((row) => row.value !== null && row.value !== undefined),
        normalizeName(memberName)
      ),
  };
};
