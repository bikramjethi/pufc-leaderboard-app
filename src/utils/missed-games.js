import { isTrackablePlayer } from "./defender-stats.js";
import { normalizeName } from "./member-match.js";

/** Games that count: played and not cancelled (upcoming and cancelled ones are nobody's absence). */
const isCountedMatch = (match) => Boolean(match?.matchPlayed) && !match.matchCancelled;

/**
 * Names on a match sheet. `attendance` is usually { TEAM: [{ name, ... }] }, but a few old sheets
 * are a plain list of names, so both shapes (and a list of { name }) are read.
 */
export const matchAttendeeNames = (attendance) => {
  const names = [];
  const add = (entry) => {
    const name = typeof entry === "string" ? entry : entry?.name;
    if (name) names.push(String(name).trim());
  };
  if (Array.isArray(attendance)) attendance.forEach(add);
  else if (attendance && typeof attendance === "object") {
    Object.values(attendance).forEach((team) => Array.isArray(team) && team.forEach(add));
  }
  return names;
};

/** Everyone who appears on a counted match sheet of the season, A to Z (no "Others" or "+1" guests). */
export const seasonPlayerNames = (matches) => {
  const byKey = new Map();
  (matches ?? []).filter(isCountedMatch).forEach((match) => {
    matchAttendeeNames(match.attendance).forEach((name) => {
      if (isTrackablePlayer(name) && !byKey.has(normalizeName(name))) byKey.set(normalizeName(name), name);
    });
  });
  return [...byKey.values()].sort((a, b) => a.localeCompare(b));
};

/**
 * The games a player missed in a season. `matches` are the season's match sheets in date order.
 * Returns { played, attended, missed: [match], firstAppearance (a match or null) }, where `played`
 * is the number of games considered. With `sinceFirstAppearance`, games before the player's first
 * game of the season are left out (so a mid-season joiner is not "missing" the weeks before they
 * arrived); a player with no appearance then has nothing to count.
 */
export const missedGames = (matches, playerName, { sinceFirstAppearance = false } = {}) => {
  const key = normalizeName(playerName);
  const counted = (matches ?? []).filter(isCountedMatch);
  const attendedIn = (match) => matchAttendeeNames(match.attendance).some((name) => normalizeName(name) === key);
  const firstIndex = counted.findIndex(attendedIn);
  const considered = sinceFirstAppearance ? (firstIndex === -1 ? [] : counted.slice(firstIndex)) : counted;
  const missed = considered.filter((match) => !attendedIn(match));
  return {
    played: considered.length,
    attended: considered.length - missed.length,
    missed,
    firstAppearance: firstIndex === -1 ? null : counted[firstIndex],
  };
};
