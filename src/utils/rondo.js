import { APP_TAB_IDS } from "../navigation/app-tab-ids.js";

/** Rules for Rondo, the helper buddy: what a tip looks like, which ones may show, and the timing. */

export const RONDO_MESSAGE_MAX = 160;
export const RONDO_GREETING_MAX = 240;

/** Rondo's first words each visit. {name} becomes the member's first name, or "mate" for a visitor. */
export const DEFAULT_RONDO_GREETING =
  "Hey {name}, I'm Rondo! I keep the ball moving around here. Want me to show you where the good stuff is?";

/** The tip about light and dark mode. Tapping it flips the theme. Staff can reword or switch it off. */
export const DEFAULT_THEME_TIP =
  "Psst {name}, did you know there is a light mode and a dark mode? Tap here and I will flip it for you! 🌗";
export const THEME_TIP_ID = "theme";

/**
 * The timing staff can change, in whole seconds, with the allowed range and the built-in value.
 * tipGapSeconds counts from when a bubble closes; firstDelaySeconds is the wait before the first hello.
 */
export const RONDO_TIMING_SETTINGS = {
  firstDelaySeconds: { label: "Wait before the first hello", min: 0, max: 120, fallback: 8 },
  tipGapSeconds: { label: "Time between tips", min: 10, max: 600, fallback: 35 },
  bubbleSeconds: { label: "How long a bubble stays on screen", min: 5, max: 60, fallback: 14 },
};

/** A whole number of seconds inside the setting's range, or null for anything else (empty, text, 12.5, out of range). */
export const parseTimingSeconds = (key, raw) => {
  const { min, max } = RONDO_TIMING_SETTINGS[key];
  if (raw === null || raw === undefined || String(raw).trim() === "") return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

/** First problem with a timing value being saved, or "" when it is fine. */
export const validateTimingSeconds = (key, raw) => {
  const { label, min, max } = RONDO_TIMING_SETTINGS[key];
  return parseTimingSeconds(key, raw) === null ? `${label}: use a whole number of seconds from ${min} to ${max}.` : "";
};

/** The wait in ms; a missing or invalid setting falls back to the built-in value. */
export const timingMs = (key, seconds) => (parseTimingSeconds(key, seconds) ?? RONDO_TIMING_SETTINGS[key].fallback) * 1000;

/** The text on Rondo's small buttons. Staff can reword them (empty means the built-in text). */
export const RONDO_LABEL_MAX = 30;
export const DEFAULT_RONDO_LABELS = {
  roam: "Let me roam again",
  hide: "Hide Rondo",
  bringBack: "⚽ Rondo",
};

/** The labels to show: each saved label (trimmed, within the limit) over the built-in one. */
export const resolveLabels = (saved) =>
  Object.fromEntries(
    Object.entries(DEFAULT_RONDO_LABELS).map(([key, fallback]) => {
      const text = typeof saved?.[key] === "string" ? saved[key].trim() : "";
      return [key, text && text.length <= RONDO_LABEL_MAX ? text : fallback];
    })
  );

/** First problem with the labels being saved, or "" when they are fine (empty ones reset to built-in). */
export const validateLabels = (labels) => {
  const tooLong = Object.keys(DEFAULT_RONDO_LABELS).find((key) => String(labels?.[key] ?? "").trim().length > RONDO_LABEL_MAX);
  return tooLong ? `Keep each button text to ${RONDO_LABEL_MAX} characters or fewer.` : "";
};

/** Used when the database is not available; mirrors the starter tips seeded in schema.sql. */
export const DEFAULT_RONDO_SUGGESTIONS = [
  { id: "default-1", message: "Psst, curious who is running away with the goals this season? Let us take a look at the top scorers! ⚽", url: "?tab=scorers-chart" },
  { id: "default-2", message: "Fancy a replay of the last few games? Let us open the weekly tracker and see how they went.", url: "?tab=weekly-tracker" },
  { id: "default-3", message: "Ever wondered who is secretly a striker and who never leaves defence? Let us check who plays where!", url: "?tab=who-plays-where" },
  { id: "default-4", message: "Right {name}, time for a table check! Let us see where everyone stands on the leaderboard.", url: "?tab=leaderboard" },
  { id: "default-5", message: "Everyone has a player card now. Let us see who has the best nickname 👀", url: "?tab=player-cards" },
  { id: "default-6", message: "Who never misses a game? Let us find out on the attendance leaderboard!", url: "?tab=attendance" },
];

/**
 * The tab id inside a link, or null when it is not a page of this app. Accepts "?tab=x", "tab=x",
 * a full app URL containing ?tab=x, or just the tab id. Nothing else (no external links).
 */
export const parseTabLink = (raw) => {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const fromQuery = text.match(/(?:^|[?&])tab=([a-z0-9-]+)/i)?.[1];
  const candidate = (fromQuery ?? text).toLowerCase();
  return APP_TAB_IDS.includes(candidate) ? candidate : null;
};

/** The stored form of a link: "?tab=<id>", or null when invalid. */
export const toCanonicalLink = (raw) => {
  const tabId = parseTabLink(raw);
  return tabId ? `?tab=${tabId}` : null;
};

/** First problem with a tip being added or edited, or "" when it is fine. */
export const validateSuggestion = ({ message, url }) => {
  const text = String(message ?? "").trim();
  if (!text) return "Write what Rondo should say.";
  if (text.length > RONDO_MESSAGE_MAX) return `Keep it to ${RONDO_MESSAGE_MAX} characters or fewer.`;
  if (!toCanonicalLink(url)) {
    return "The URL must be a page of this app, like ?tab=weekly-tracker (pick one from the list).";
  }
  return "";
};

const firstWord = (name) => String(name ?? "").trim().split(/\s+/)[0];

/** Replaces {name} in a tip with the member's first name, or "mate" for a visitor. */
export const fillName = (message, memberName) =>
  String(message ?? "").replace(/\{name\}/gi, firstWord(memberName) || "mate");

/** The hello for this visitor from the template staff saved (or the default when there is none). */
export const buildGreeting = (memberName, template = DEFAULT_RONDO_GREETING) =>
  fillName(String(template ?? "").trim() || DEFAULT_RONDO_GREETING, memberName);

/** First problem with a greeting being saved, or "" when it is fine (an empty one resets to the default). */
export const validateGreeting = (text) =>
  String(text ?? "").trim().length > RONDO_GREETING_MAX
    ? `Keep the hello to ${RONDO_GREETING_MAX} characters or fewer.`
    : "";

/**
 * Picks the next tip: only ones whose page is available right now and is not the page the visitor
 * is already on, never the one shown last (unless it is the only choice). Null when none qualify.
 */
export const pickSuggestion = (
  suggestions,
  { lastId = null, currentTab = null, isTabAvailable = () => true, isActionAvailable = () => true, random = Math.random } = {}
) => {
  const usable = (suggestions ?? []).filter((s) => {
    if (s?.action) return isActionAvailable(s.action);
    const tabId = parseTabLink(s?.url);
    return tabId && tabId !== currentTab && isTabAvailable(tabId);
  });
  const fresh = usable.filter((s) => s.id !== lastId);
  const pool = fresh.length > 0 ? fresh : usable;
  return pool.length === 0 ? null : pool[Math.floor(random() * pool.length)];
};

/** First problem with the theme tip text being saved, or "" when fine (empty resets to the built-in text). */
export const validateThemeTip = (text) =>
  String(text ?? "").trim().length > RONDO_MESSAGE_MAX ? `Keep it to ${RONDO_MESSAGE_MAX} characters or fewer.` : "";

/**
 * Everything staff can set about Rondo, from the saved app_config value (anything may be missing or
 * malformed): { greeting, firstDelaySeconds, tipGapSeconds, bubbleSeconds, labels, themeTip,
 * themeTipEnabled }. Missing values are null (labels: "") so the built-in ones are used; the theme
 * tip is on unless staff switched it off.
 */
export const parseRondoSettings = (value) => {
  const text = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);
  return {
    greeting: text(value?.greeting),
    firstDelaySeconds: parseTimingSeconds("firstDelaySeconds", value?.firstDelaySeconds),
    tipGapSeconds: parseTimingSeconds("tipGapSeconds", value?.tipGapSeconds),
    bubbleSeconds: parseTimingSeconds("bubbleSeconds", value?.bubbleSeconds),
    labels: Object.fromEntries(
      Object.keys(DEFAULT_RONDO_LABELS).map((key) => {
        const saved = typeof value?.labels?.[key] === "string" ? value.labels[key].trim() : "";
        return [key, saved.length <= RONDO_LABEL_MAX ? saved : ""];
      })
    ),
    themeTip: text(value?.themeTip),
    themeTipEnabled: value?.themeTipEnabled !== false,
  };
};

/** The tips Rondo rotates through: the saved ones, plus the theme tip when it is switched on. */
export const withThemeTip = (suggestions, { themeTip, themeTipEnabled }) =>
  themeTipEnabled
    ? [...(suggestions ?? []), { id: THEME_TIP_ID, message: themeTip || DEFAULT_THEME_TIP, action: "theme" }]
    : suggestions ?? [];

// ---- Where Rondo sits on screen (drag and drop, remembered between visits) ----

/** Keeps the ball fully on screen: `ball` is its size in px, `edge` the margin to keep. */
export const clampSpot = ({ x, y }, { width, height, ball, edge }) => ({
  x: Math.round(Math.min(Math.max(x, edge), Math.max(width - ball - edge, edge))),
  y: Math.round(Math.min(Math.max(y, edge), Math.max(height - ball - edge, edge))),
});

/**
 * A spot as fractions of the free space, so a saved position lands in the same relative place on a
 * bigger or smaller window or a phone: { rx: 0..1, ry: 0..1 }.
 */
export const spotToRatio = ({ x, y }, { width, height, ball, edge }) => ({
  rx: (x - edge) / Math.max(width - ball - edge * 2, 1),
  ry: (y - edge) / Math.max(height - ball - edge * 2, 1),
});

export const ratioToSpot = ({ rx, ry }, view) =>
  clampSpot(
    {
      x: view.edge + rx * Math.max(view.width - view.ball - view.edge * 2, 1),
      y: view.edge + ry * Math.max(view.height - view.ball - view.edge * 2, 1),
    },
    view
  );

/** A stored position, or null when it is missing or not two numbers in 0..1. */
export const parseSavedRatio = (json) => {
  try {
    const { rx, ry } = JSON.parse(json ?? "null") ?? {};
    const ok = (n) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1;
    return ok(rx) && ok(ry) ? { rx, ry } : null;
  } catch {
    return null;
  }
};
