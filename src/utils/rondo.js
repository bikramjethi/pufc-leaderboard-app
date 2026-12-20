import { APP_TAB_IDS } from "../navigation/app-tab-ids.js";

/** Rules for Rondo, the helper buddy: what a tip looks like, which ones may show, and the timing. */

export const RONDO_MESSAGE_MAX = 160;

/** Milliseconds: the first hello, the gap between tips (random in this range), and how long a bubble stays. */
export const RONDO_TIMING = {
  firstDelay: 8000,
  minGap: 45000,
  maxGap: 90000,
  bubbleLife: 14000,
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

export const buildGreeting = (memberName) => {
  const who = firstWord(memberName);
  return `Hey${who ? ` ${who}` : ""}, I'm Rondo! I keep the ball moving around here. Want me to show you where the good stuff is?`;
};

/**
 * Picks the next tip: only ones whose page is available right now and is not the page the visitor
 * is already on, never the one shown last (unless it is the only choice). Null when none qualify.
 */
export const pickSuggestion = (suggestions, { lastId = null, currentTab = null, isTabAvailable = () => true, random = Math.random } = {}) => {
  const usable = (suggestions ?? []).filter((s) => {
    const tabId = parseTabLink(s?.url);
    return tabId && tabId !== currentTab && isTabAvailable(tabId);
  });
  const fresh = usable.filter((s) => s.id !== lastId);
  const pool = fresh.length > 0 ? fresh : usable;
  return pool.length === 0 ? null : pool[Math.floor(random() * pool.length)];
};

export const nextGapMs = (random = Math.random) =>
  RONDO_TIMING.minGap + Math.floor(random() * (RONDO_TIMING.maxGap - RONDO_TIMING.minGap));
