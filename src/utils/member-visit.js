import { getChase } from "./member-chase.js";
import { isMemberPlayer } from "./member-match.js";

const storageKey = (userId) => `pufc-last-visit-${userId}`;

// Storage can throw (private mode, blocked cookies); a visit snapshot is a nicety, never required.
export const readSnapshot = (userId) => {
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const writeSnapshot = (userId, snapshot) => {
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(snapshot));
  } catch {
    // ignore: the next visit simply has nothing to compare against
  }
};

/** The member's standing in one season right now: goals rank, goals, games, and the club's games. */
export const buildSnapshot = ({ season, players, memberName, now = Date.now() }) => {
  const chase = getChase(players, memberName, "goals");
  const me = (players ?? []).find((p) => isMemberPlayer(p, memberName));
  if (!chase || !me) return null;
  const roster = players.filter((p) => p?.name && p.name !== "Others");
  return {
    at: now,
    season: String(season),
    rank: chase.rank,
    goals: chase.value,
    matches: Number(me.matches) || 0,
    seasonGames: Math.max(0, ...roster.map((p) => Number(p.matches) || 0)),
  };
};

/**
 * What changed between two snapshots of the same season. `rankChange` is positive when the
 * member moved up. `missed` is the games played by the club that the member was not part of.
 */
export const diffSnapshots = (before, after) => {
  if (!before || !after || before.season !== after.season) return null;
  const newGames = Math.max(0, after.seasonGames - before.seasonGames);
  const played = Math.max(0, after.matches - before.matches);
  return {
    since: before.at,
    rankChange: before.rank - after.rank,
    rank: after.rank,
    goals: after.goals - before.goals,
    newGames,
    played: Math.min(played, newGames),
    missed: Math.max(0, newGames - played),
  };
};
