/**
 * Admin-configured birthday celebrations: one per calendar date (month and day, no year).
 * A row is { id, month, day, player_name, greeting, rondo_message, enabled }.
 */

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // February allows 29: the year is not stored

export const DEFAULT_GREETING = "Happy Birthday {name}! 🎂🎉";

const isLeapYear = (year) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

export const daysInMonth = (month) => DAYS_IN_MONTH[Number(month) - 1] ?? 31;

export const isValidMonthDay = (month, day) => {
  const m = Number(month);
  const d = Number(day);
  return Number.isInteger(m) && Number.isInteger(d) && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(m);
};

/** "25 Dec" for a month and day. */
export const formatMonthDay = (month, day) => `${day} ${MONTH_NAMES[Number(month) - 1]?.slice(0, 3) ?? "?"}`;

/** First problem with a celebration about to be saved, or "" when it is fine. */
export const validateCelebration = ({ month, day, name }) => {
  if (!isValidMonthDay(month, day)) return "Pick a valid month and day.";
  if (!String(name ?? "").trim()) return "Enter the name to celebrate (a nickname is fine).";
  return "";
};

/** Rows in calendar order. */
export const sortCelebrations = (rows) => [...(rows ?? [])].sort((a, b) => a.month - b.month || a.day - b.day);

/**
 * The enabled celebration for today (in the visitor's own timezone), or null. A 29 Feb row is shown
 * on 28 Feb in years without one, unless 28 Feb has a row of its own.
 */
export const celebrationFor = (rows, now = new Date()) => {
  const month = now.getMonth() + 1;
  const day = now.getDate();
  const live = (rows ?? []).filter((row) => row.enabled !== false);
  const exact = live.find((row) => row.month === month && row.day === day);
  if (exact) return exact;
  if (month === 2 && day === 28 && !isLeapYear(now.getFullYear())) {
    return live.find((row) => row.month === 2 && row.day === 29) ?? null;
  }
  return null;
};

const withName = (text, name) => String(text).replace(/\{name\}/gi, () => name);

/** What to show for a celebration: { name, greeting, rondo }, with {name} filled in. The Rondo text falls back to the greeting. */
export const celebrationTexts = (row) => {
  const name = String(row.player_name ?? "").trim();
  const greeting = withName(String(row.greeting ?? "").trim() || DEFAULT_GREETING, name);
  const rondo = String(row.rondo_message ?? "").trim();
  return { name, greeting, rondo: rondo ? withName(rondo, name) : greeting };
};
