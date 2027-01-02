/**
 * Season control: which seasons exist, which are paused and which one every tab opens on. The state is a small
 * document kept in Supabase (app_config key "seasons", changed from Admins Corner -> Season Control):
 *   { default: "2027", seasons: { "2026": "active", "2027": "paused" } }
 * At startup `applySeasonControl` folds it into the leaderboard config, so a new season appears in every
 * season picker and becomes the default without anyone editing code. Seasons before the first controlled
 * year (2026) keep coming from the static config.
 */

export const SEASON_CONTROL_KEY = "seasons";
/** The first season the control knows about: the first one whose data lives in Supabase. */
export const FIRST_CONTROLLED_SEASON = 2026;

const YEAR = /^\d{4}$/;
/** Config keys holding a list of seasons that grows with new seasons (finalSeasons and the like do not). */
const SEASON_LIST_KEYS = new Set(["seasons", "dataSeason", "trackerSeasons", "rosterAbsenceSeasons"]);
/** Whole config sections that are about finished calendar years with hand-made data, so new seasons are not added. */
const UNCONTROLLED_SECTIONS = new Set(["ANNUAL_AWARDS"]);

const isPlainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isControlledYear = (value) => YEAR.test(String(value)) && Number(value) >= FIRST_CONTROLLED_SEASON;

/** What the app holds once a control document has been applied (starts empty: nothing paused, static config). */
let current = { default: null, seasons: {} };

/**
 * A clean { default, seasons } from whatever was stored, or null when there is nothing usable. Unknown years
 * and statuses are dropped; the default must be an active season (else the newest active one).
 */
export const parseSeasonControl = (raw) => {
  if (!isPlainObject(raw) || !isPlainObject(raw.seasons)) return null;
  const seasons = {};
  Object.entries(raw.seasons).forEach(([year, status]) => {
    if (isControlledYear(year) && (status === "active" || status === "paused")) seasons[year] = status;
  });
  const years = Object.keys(seasons).sort();
  if (years.length === 0) return null;
  const active = years.filter((year) => seasons[year] === "active");
  const wanted = String(raw.default ?? "");
  return { default: active.includes(wanted) ? wanted : (active.at(-1) ?? null), seasons };
};

/** The list with every controlled season added, keeping its order (newest first or last), its "all" entries and its position. */
export const extendSeasonList = (list, years) => {
  const isYear = (item) => YEAR.test(String(item));
  const first = list.findIndex(isYear);
  const last = list.findLastIndex(isYear);
  const existing = list.filter(isYear).map(String);
  const descending = existing.length > 1 && Number(existing[0]) > Number(existing.at(-1));
  const merged = [...new Set([...existing, ...years])].sort((a, b) => (descending ? b - a : a - b));
  return [...list.slice(0, first), ...merged, ...list.slice(last + 1)];
};

const walk = (node, control, years, top) => {
  Object.entries(node).forEach(([key, value]) => {
    if (top && UNCONTROLLED_SECTIONS.has(key)) return;
    if (Array.isArray(value) && SEASON_LIST_KEYS.has(key) && value.map(String).includes(String(FIRST_CONTROLLED_SEASON))) {
      node[key] = extendSeasonList(value, years);
    } else if (key === "defaultSeason" && isControlledYear(value) && control.default) {
      node[key] = control.default;
    } else if (isPlainObject(value)) {
      walk(value, control, years, false);
    }
  });
};

/**
 * Fold the control document into the config (in place) and remember it. Every list of seasons that already
 * covers 2026 gains the new seasons; every default that points at a controlled season follows the default.
 * Returns true when something was applied. Run it after the remote config override, before the app loads.
 */
export const applySeasonControl = (config, raw) => {
  const control = parseSeasonControl(raw);
  if (!control) return false;
  current = control;
  walk(config, control, Object.keys(control.seasons), true);
  return true;
};

/** The control in force ({ default, seasons }), empty until one has been applied. */
export const getSeasonControl = () => current;

export const isSeasonPaused = (season) => current.seasons[String(season)] === "paused";

/** The seasons with this status in force, newest first (as strings). */
export const seasonsWithStatus = (status) =>
  Object.keys(current.seasons)
    .filter((year) => current.seasons[year] === status)
    .sort((a, b) => Number(b) - Number(a));

/** The year to offer when starting a new season: the one after the newest that exists. */
export const nextSeasonYear = (years) => {
  const numbers = (years ?? []).map(Number).filter(Number.isFinite);
  return numbers.length > 0 ? Math.max(...numbers) + 1 : new Date().getFullYear();
};

/** Weekday choices for a season's match days (Postgres numbering: 0 Sunday ... 6 Saturday). */
export const WEEKDAY_OPTIONS = [
  { value: "0", label: "Sunday" },
  { value: "1", label: "Monday" },
  { value: "2", label: "Tuesday" },
  { value: "3", label: "Wednesday" },
  { value: "4", label: "Thursday" },
  { value: "5", label: "Friday" },
  { value: "6", label: "Saturday" },
];

/** Why a season cannot be started, or "" when it is fine. `years` are the seasons that already exist. */
export const startSeasonProblem = ({ year, weekend, midweek }) => {
  const n = Number(year);
  if (!Number.isInteger(n) || !YEAR.test(String(year)) || n < FIRST_CONTROLLED_SEASON || n > 2100) {
    return `Enter a year from ${FIRST_CONTROLLED_SEASON} to 2100.`;
  }
  if (weekend === "" && midweek === "") return "Choose at least one match day.";
  if (weekend !== "" && weekend === midweek) return "The weekend and midweek match days must be different days.";
  return "";
};
