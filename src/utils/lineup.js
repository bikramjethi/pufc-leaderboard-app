import { normalizeName } from "./member-match.js";
import { MONTH_SHORT } from "./year-review/matches.js";

/**
 * Create Lineup rules that do not need React: the slots of a team, the saved-lineup format (the
 * `payload` of public.match_lineups) and who may still change a saved lineup.
 */

export const TEAM_COLORS = ["RED", "BLUE", "BLACK", "WHITE", "YELLOW"];
export const POSITIONS = ["GK", "LB", "CB", "RB", "LM", "CM", "RM", "ST"];
export const MATCH_MODES = {
  "8v8": ["GK", "LB", "CB", "RB", "LM", "CM", "RM", "ST"],
  "9v9": ["GK", "LB", "CB", "RB", "LM", "CM", "RM", "ST", "ST"],
};
export const DEFAULT_MATCH_MODE = "8v8";

export const isValidTeamColor = (color) => TEAM_COLORS.includes(String(color || "").toUpperCase());

/** One empty slot per position of the mode: [{ slotId, position, name: "" }]. */
export const buildTeamPlayersForMode = (mode) =>
  (MATCH_MODES[mode] || MATCH_MODES[DEFAULT_MATCH_MODE]).map((position, idx) => ({
    slotId: `${position}-${idx}`,
    position,
    name: "",
  }));

/** Fits a list of { position, name } onto the slots of `mode` (the n-th ST goes to the n-th ST slot). */
export const normalizeTeamPlayers = (teamPlayers, mode = DEFAULT_MATCH_MODE) => {
  const template = buildTeamPlayersForMode(mode);
  const byPos = new Map();
  (Array.isArray(teamPlayers) ? teamPlayers : [])
    .filter((p) => p?.position && POSITIONS.includes(String(p.position)))
    .forEach((p) => {
      const pos = String(p.position);
      const list = byPos.get(pos) || [];
      list.push(String(p.name || ""));
      byPos.set(pos, list);
    });

  return template.map((slot) => {
    const names = byPos.get(slot.position) || [];
    const name = names.length ? names.shift() : "";
    return { ...slot, name };
  });
};

const toSlots = (players) => (players ?? []).map((p) => ({ position: String(p?.position ?? ""), name: String(p?.name ?? "").trim() }));

/** The form state as the saved format: { mode, team1Color, team2Color, team1: [{ position, name }], team2 }. */
export const toLineupPayload = ({ matchMode, team1Color, team2Color, team1Players, team2Players }) => ({
  mode: matchMode === "9v9" ? "9v9" : "8v8",
  team1Color: String(team1Color || "RED").toUpperCase(),
  team2Color: String(team2Color || "BLUE").toUpperCase(),
  team1: toSlots(team1Players),
  team2: toSlots(team2Players),
});

/** The saved format back as form state, or null when it is not a lineup. */
export const fromLineupPayload = (payload) => {
  if (!payload || typeof payload !== "object") return null;
  const matchMode = payload.mode === "9v9" ? "9v9" : "8v8";
  return {
    matchMode,
    team1Color: isValidTeamColor(payload.team1Color) ? String(payload.team1Color).toUpperCase() : "RED",
    team2Color: isValidTeamColor(payload.team2Color) ? String(payload.team2Color).toUpperCase() : "BLUE",
    team1Players: normalizeTeamPlayers(payload.team1, matchMode),
    team2Players: normalizeTeamPlayers(payload.team2, matchMode),
  };
};

/** Stable text of a lineup, to tell whether the form differs from what was saved. */
export const lineupKey = (state) => JSON.stringify(toLineupPayload(state));

export const lineupIsEmpty = ({ team1Players, team2Players }) =>
  ![...(team1Players ?? []), ...(team2Players ?? [])].some((p) => String(p?.name ?? "").trim());

/** Things worth a second look: the same player twice. Warnings only, nothing blocks saving. */
export const lineupWarnings = ({ team1Players, team2Players }) => {
  const seen = new Map(); // key -> { name, count }
  [...(team1Players ?? []), ...(team2Players ?? [])].forEach((p) => {
    const key = normalizeName(p?.name);
    if (!key) return;
    const entry = seen.get(key) ?? { name: String(p.name).trim(), count: 0 };
    entry.count += 1;
    seen.set(key, entry);
  });
  return [...seen.values()].filter((entry) => entry.count > 1).map((entry) => `${entry.name} is in the lineup more than once.`);
};

const pad = (n) => String(n).padStart(2, "0");
/** YYYY-MM-DD on the visitor's own calendar. */
export const localDateIso = (now = new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const utcDateIso = (now) => now.toISOString().slice(0, 10);

export const addDays = (iso, days) => {
  const [year, month, day] = iso.split("-").map(Number);
  return utcDateIso(new Date(Date.UTC(year, month - 1, day + days)));
};

/**
 * Members may change a lineup until the day after the match date (UTC), staff until the match is
 * final. Mirrors save_match_lineup() in supabase/rls.sql, which has the last word.
 */
export const isLineupLocked = ({ matchDate, isStaff, now = new Date() }) => {
  if (isStaff || !matchDate) return false;
  return utcDateIso(now) > addDays(matchDate, 1);
};

/** The match to open first: the first one that is today or later, else the first in the list. */
export const pickDefaultMatchId = (matches, today = localDateIso()) =>
  (matches.find((match) => match.matchDate >= today) ?? matches[0])?.id ?? "";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** "Sat 4 Jul 2026" for a match (matchDate is YYYY-MM-DD). */
export const matchLabel = (match) => {
  const [year, month, day] = String(match?.matchDate ?? "").split("-").map(Number);
  if (!year || !month || !day) return match?.id ?? "";
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${weekday} ${day} ${MONTH_SHORT[month - 1]} ${year}`;
};

const named = (slots) =>
  (Array.isArray(slots) ? slots : [])
    .map((slot) => ({ name: String(slot?.name ?? "").trim(), position: String(slot?.position ?? "").toUpperCase() }))
    .filter((slot) => slot.name);

/**
 * The two teams of a saved lineup, for showing on the pitch: [{ color, side, players: [{ name, position }] }].
 * Empty slots are left out. A list, not an object keyed by colour, so two teams can never collide.
 * Empty for something that is not a lineup.
 */
export const lineupToTeams = (payload) => {
  if (!payload || typeof payload !== "object") return [];
  return [
    { color: String(payload.team1Color || "RED").toUpperCase(), side: "team1", players: named(payload.team1) },
    { color: String(payload.team2Color || "BLUE").toUpperCase(), side: "team2", players: named(payload.team2) },
  ];
};

/**
 * A saved lineup as the starting point of a match entry: { matchMode, team1Color, team2Color,
 * team1: [{ name, position }], team2 }, named players only. Null for something that is not a lineup.
 */
export const lineupToEntry = (payload) => {
  const state = fromLineupPayload(payload);
  if (!state) return null;
  const [team1, team2] = lineupToTeams(payload);
  return { matchMode: state.matchMode, team1Color: state.team1Color, team2Color: state.team2Color, team1: team1.players, team2: team2.players };
};

/** Why a lineup cannot be saved, or "". Both teams in one colour would merge into one team everywhere else. */
export const lineupBlocker = ({ team1Color, team2Color }) =>
  String(team1Color).toUpperCase() === String(team2Color).toUpperCase() ? "Pick two different team colours." : "";

/** YYYY-MM-DD from a match's DD/MM/YYYY (or DD-MM-YYYY) date, or "" when it does not parse. */
export const matchDateToIso = (text) => {
  const found = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(String(text ?? "").trim());
  return found ? `${found[3]}-${pad(found[2])}-${pad(found[1])}` : "";
};
