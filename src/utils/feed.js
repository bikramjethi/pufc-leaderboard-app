import { photoFromRow } from "./member-profile.js";

/** Rules and small helpers for the Feed (text-only threads). The database enforces the same limits. */

export const FEED_TITLE_MAX = 80;
export const FEED_BODY_MAX = 500;
export const FEED_REACTIONS = ["🔥", "👏", "😂", "❤️", "👍"];

const clean = (text) => String(text ?? "").trim();

/** First problem with a new thread, or "" when it is fine. */
export const validateThread = ({ title, body }) => {
  if (!clean(title)) return "Give the thread a title.";
  if (clean(title).length > FEED_TITLE_MAX) return `Keep the title to ${FEED_TITLE_MAX} characters or fewer.`;
  return validateMessage(body);
};

/** First problem with a message, or "" when it is fine. */
export const validateMessage = (body) => {
  if (!clean(body)) return "Write something first.";
  if (clean(body).length > FEED_BODY_MAX) return `Keep it to ${FEED_BODY_MAX} characters or fewer.`;
  return "";
};

/**
 * Reaction rows ({ emoji, player_id }) as [{ emoji, count, mine }] for the emoji that have at least
 * one reaction, in the fixed emoji order. `mine` is true when `myPlayerId` has used it.
 */
export const groupReactions = (rows, myPlayerId = null) =>
  FEED_REACTIONS.map((emoji) => {
    const used = (rows ?? []).filter((row) => row.emoji === emoji);
    return { emoji, count: used.length, mine: myPlayerId !== null && used.some((row) => row.player_id === myPlayerId) };
  }).filter((entry) => entry.count > 0);

/**
 * Splits threads (already in the order the database returned them) into the member's own pins,
 * the admin-pinned announcements, and everything else. A thread the member pinned is shown only in
 * their own section.
 */
export const partitionThreads = (threads, myPinnedIds = new Set()) => {
  const mine = [];
  const announcements = [];
  const rest = [];
  (threads ?? []).forEach((thread) => {
    if (myPinnedIds.has(thread.id)) mine.push(thread);
    else if (thread.pinned) announcements.push(thread);
    else rest.push(thread);
  });
  return { mine, announcements, rest };
};

/** Message rows (oldest first, any threads mixed) as a Map from thread id to that thread's messages. */
export const groupMessagesByThread = (rows) => {
  const byThread = new Map();
  (rows ?? []).forEach((row) => {
    if (!byThread.has(row.thread_id)) byThread.set(row.thread_id, []);
    byThread.get(row.thread_id).push(row);
  });
  return byThread;
};

/**
 * What an expanded thread shows: the opening message always, then the latest replies, so a long
 * thread does not push everything else off the page. `earlier` is how many in between are folded
 * away behind a "show earlier" button.
 */
export const visibleMessages = (messages, showAll = false, maxShown = 10) => {
  const list = messages ?? [];
  if (showAll || list.length <= maxShown) return { shown: list, earlier: 0 };
  const tail = list.slice(list.length - (maxShown - 1));
  return { shown: [list[0], ...tail], earlier: list.length - maxShown };
};

/** "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago", then a short date. */
export const formatWhen = (timestamp, now = Date.now()) => {
  const then = new Date(timestamp).getTime();
  if (Number.isNaN(then)) return "";
  const minutes = Math.floor((now - then) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 14) return `${days} days ago`;
  return new Date(then).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};

/**
 * True when a thread has activity the visitor has not seen. `seen` maps thread id to the activity
 * time they last saw; a thread never opened counts as seen up to `firstVisit` so a first visit
 * does not mark everything as new.
 */
export const hasNewActivity = (thread, seen = {}, firstVisit = null) => {
  const baseline = seen[thread.id] ?? firstVisit;
  if (!baseline) return false;
  return new Date(thread.last_activity_at).getTime() > new Date(baseline).getTime();
};

/** The name to show for an author: the player's name, or a label for staff without a player. */
export const authorName = (row) => row?.author?.player_name || "PUFC admin";

/**
 * { path, version } of the author's profile photo, or null. The nested profile can come back as an
 * object or as a one-item list depending on how the relationship is read, so both are handled.
 */
export const authorPhoto = (row) => {
  const nested = row?.author?.member_profiles;
  return photoFromRow(Array.isArray(nested) ? nested[0] : nested);
};

/** Up to two capital letters for an avatar without a photo: "Jethi Kumar" -> "JK", "Amy" -> "A". */
export const initials = (name) =>
  String(name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("") || "?";

/** A stable hue (0-359) for a name, so each person keeps the same avatar colour. */
export const avatarHue = (name) =>
  [...String(name ?? "")].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 360, 7);
