import { isTrackablePlayer } from "./defender-stats.js";
import { normalizeName } from "./member-match.js";

/**
 * Every name on a match sheet, whichever team they were on. `attendance` is usually
 * { TEAM: [{ name, ... }] }, but a few old sheets are a plain list of names.
 */
const sheetNames = (attendance) => {
  const toName = (entry) => (typeof entry === "string" ? entry : entry?.name);
  const lists = Array.isArray(attendance)
    ? [attendance]
    : attendance && typeof attendance === "object"
      ? Object.values(attendance).filter(Array.isArray)
      : [];
  return lists.flat().map(toName).filter(Boolean);
};

/**
 * How many played matches `playerName` shared with each other player, across the given match
 * sheets (any number of seasons): both were part of the same game, as teammates or opponents.
 * Cancelled and upcoming games do not count. Returns a Map of normalised name -> number of matches
 * (players who never appeared in a game with them are absent).
 */
export const sharedMatches = (matches, playerName) => {
  const me = normalizeName(playerName);
  const counts = new Map();
  if (!me) return counts;
  (matches ?? []).forEach((match) => {
    if (!match?.matchPlayed || match.matchCancelled) return;
    const names = new Set(sheetNames(match.attendance).filter(isTrackablePlayer).map(normalizeName));
    if (!names.has(me)) return;
    names.forEach((name) => {
      if (name !== me) counts.set(name, (counts.get(name) ?? 0) + 1);
    });
  });
  return counts;
};

/** Players with the most shared matches first; ties (and everyone, until the counts are known) A to Z. */
export const sortBySharedMatches = (players, counts) =>
  [...players].sort(
    (a, b) =>
      (counts?.get(normalizeName(b.name)) ?? 0) - (counts?.get(normalizeName(a.name)) ?? 0) ||
      a.name.localeCompare(b.name)
  );
