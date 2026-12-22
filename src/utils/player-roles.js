import { getPlayersFromAttendance, isTrackablePlayer } from "./defender-stats.js";
import { isFifaPosition } from "./fifa-cards.js";

/**
 * A player's official role: a position (ST, LW, ...) plus a player type ("Target Man", "False 9").
 * Staff set it; raters do not pick a position. Stored in player_card_overrides (see rls.sql).
 */

/** Longest player type (the database check is the same). */
export const PLAYER_TYPE_MAX = 24;

/** Common player types per position, offered as suggestions; any text up to the limit is fine. */
export const PLAYER_TYPE_SUGGESTIONS = {
  GK: ["Sweeper Keeper", "Shot Stopper", "Traditional"],
  CB: ["Ball-playing CB", "Stopper", "Sweeper", "Cover"],
  LB: ["Full-back", "Wing-back", "Inverted Full-back"],
  RB: ["Full-back", "Wing-back", "Inverted Full-back"],
  CDM: ["Anchor Man", "Ball Winner", "Deep Playmaker"],
  CM: ["Box-to-Box", "Deep Playmaker", "Ball Winner", "Mezzala"],
  CAM: ["Playmaker", "Trequartista", "Shadow Striker"],
  LM: ["Wide Midfielder", "Wide Playmaker", "Winger"],
  RM: ["Wide Midfielder", "Wide Playmaker", "Winger"],
  LW: ["Inside Forward", "Winger", "Inverted Winger"],
  RW: ["Inside Forward", "Winger", "Inverted Winger"],
  SS: ["Second Striker", "Shadow Striker", "False 9"],
  ST: ["Target Man", "False 9", "Poacher", "Advanced Forward", "Pressing Forward"],
};

/** "ST · False 9", or just "ST" when there is no type, or "" when there is no position. */
export const roleLabel = (position, playerType) => {
  if (!position) return "";
  return playerType ? `${position} · ${playerType}` : position;
};

/** A player needs this many match-sheet appearances, and this share of them at one position, to be suggested. */
export const SUGGEST_MIN_APPEARANCES = 5;
export const SUGGEST_MIN_SHARE = 0.7;

/**
 * Positions the match sheets already make clear: players listed at one position in at least 70% of
 * at least 5 appearances (rotating-keeper stints do not count). Returns
 * [{ name, position, appearances, share }]; spread-out players are left for an admin to decide.
 */
export const suggestPositions = (matches) => {
  const counts = new Map(); // name -> Map(position -> n)
  (matches ?? []).forEach((match) => {
    if (!match?.matchPlayed || match.matchCancelled) return;
    getPlayersFromAttendance(match.attendance).forEach((player) => {
      const position = String(player.position ?? "").trim().toUpperCase();
      if (!isFifaPosition(position) || !isTrackablePlayer(player.name)) return;
      if (position === "GK" && player.rotatedGoalie) return;
      if (!counts.has(player.name)) counts.set(player.name, new Map());
      const byPosition = counts.get(player.name);
      byPosition.set(position, (byPosition.get(position) ?? 0) + 1);
    });
  });

  const out = [];
  counts.forEach((byPosition, name) => {
    const appearances = [...byPosition.values()].reduce((a, b) => a + b, 0);
    const [position, uses] = [...byPosition].sort((a, b) => b[1] - a[1])[0];
    const share = uses / appearances;
    if (appearances >= SUGGEST_MIN_APPEARANCES && share >= SUGGEST_MIN_SHARE) {
      out.push({ name, position, appearances, share });
    }
  });
  return out.sort((a, b) => a.name.localeCompare(b.name));
};
