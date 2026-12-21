import { fillName, parseRondoSettings, RONDO_MESSAGE_MAX } from "./rondo.js";
import { isMemberPlayer } from "./member-match.js";

/**
 * Tips that depend on who is looking and where: a birthday wish, a nudge to fill in the profile
 * (Player Cards page) and a "catch that player" nudge (leaderboard page). Staff can reword or
 * switch off each one; {name}, {rival} and {gap} are filled in.
 */
export const SMART_TIPS = {
  birthday: {
    title: "🎂 Birthday wish",
    help: "Shown as the next bubble on the member's birthday, once a day on each device, and counts as the hello. Uses {name}.",
    text: "Happy birthday {name}! 🎂🎉 The whole PUFC squad is cheering for you today. Have a cracking one!",
  },
  profile: {
    title: "✍️ Empty profile nudge",
    help: "On the Profile Cards page, when the member has not answered any profile question. Opens My Profile. Uses {name}.",
    text: "{name}, your player card is still empty. Tell us about yourself in My Profile, it takes two minutes! ✍️",
  },
  overtake: {
    title: "🏃 Catch-up nudge",
    help: 'On the Leaderboard page: the nearest player with more goals. Uses {name}, {rival} and {gap} (like "3 goals").',
    text: "{name}, {rival} is just {gap} ahead of you on the goals chart. Time to go and catch them! 🏃",
  },
};
export const SMART_TIP_KEYS = Object.keys(SMART_TIPS);

/** Saved smart tips from the app_config value: { [key]: { text: string|null, enabled } }; bad entries are ignored. */
export const parseSmartTips = (value) =>
  Object.fromEntries(
    SMART_TIP_KEYS.map((key) => {
      const saved = value?.smartTips?.[key];
      const text = typeof saved?.text === "string" ? saved.text.trim() : "";
      return [key, { text: text && text.length <= RONDO_MESSAGE_MAX ? text : null, enabled: saved?.enabled !== false }];
    })
  );

/** Every Rondo setting staff can change, parsed from the saved app_config value (see parseRondoSettings). */
export const parseAllRondoSettings = (value) => ({ ...parseRondoSettings(value), smartTips: parseSmartTips(value) });

/** The wording and on/off state for one smart tip, from the saved settings (missing = built-in text, on). */
export const resolveSmartTip = (smartTips, key) => ({
  text: smartTips?.[key]?.text || SMART_TIPS[key].text,
  enabled: smartTips?.[key]?.enabled !== false,
});

/** First problem with a smart tip text being saved, or "" when it is fine (empty = built-in). */
export const validateSmartTipText = (text) =>
  String(text ?? "").trim().length > RONDO_MESSAGE_MAX ? `Keep it to ${RONDO_MESSAGE_MAX} characters or fewer.` : "";

/** Fills {name} (first name) plus any other {placeholder} given in `vars`. */
export const fillTemplate = (message, memberName, vars = {}) =>
  Object.entries(vars).reduce(
    (text, [key, value]) => text.replace(new RegExp(`\\{${key}\\}`, "gi"), () => String(value)),
    fillName(message, memberName)
  );

const isLeapYear = (year) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

/**
 * True when today (in the visitor's own timezone) is the birthday in "YYYY-MM-DD". The text is split
 * by hand, not parsed as a Date, which would read it as UTC and can land on the wrong day. A 29 Feb
 * birthday is celebrated on 28 Feb in years without one.
 */
export const isBirthdayToday = (dateOfBirth, now = new Date()) => {
  const match = String(dateOfBirth ?? "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const month = Number(match[2]);
  let day = Number(match[3]);
  if (month === 2 && day === 29 && !isLeapYear(now.getFullYear())) day = 28;
  return month === now.getMonth() + 1 && day === now.getDate();
};

/** A "2026-12-21" style key for today, used to show the birthday wish only once a day. */
export const dayKey = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

const goalsOf = (player) => Number(player?.goals) || 0;

/**
 * The member's nearest rival on goals: the player with the fewest goals among those with more than
 * the member, and how far ahead they are. Null when the member is not in the list or is already top.
 */
export const findOvertakeTarget = (players, memberName) => {
  const me = (players ?? []).find((p) => isMemberPlayer(p, memberName));
  if (!me) return null;
  const ahead = players.filter((p) => p !== me && goalsOf(p) > goalsOf(me));
  if (ahead.length === 0) return null;
  const nearest = ahead.reduce((best, p) => {
    if (goalsOf(p) !== goalsOf(best)) return goalsOf(p) < goalsOf(best) ? p : best;
    return String(p.name).localeCompare(String(best.name)) < 0 ? p : best;
  });
  return { rival: nearest.name, gap: goalsOf(nearest) - goalsOf(me), rank: ahead.length + 1 };
};

const goalsText = (gap) => `${gap} goal${gap === 1 ? "" : "s"}`;

/**
 * The birthday wish for this member, or null (not their birthday, switched off, or already shown
 * today according to `lastShownDay`).
 */
export const buildBirthdayTip = ({ memberName, dateOfBirth, smartTips, lastShownDay = null, now = new Date() }) => {
  const { text, enabled } = resolveSmartTip(smartTips, "birthday");
  if (!enabled || !memberName || !isBirthdayToday(dateOfBirth, now) || lastShownDay === dayKey(now)) return null;
  return { id: "birthday", text: fillTemplate(text, memberName), tabId: null };
};

/**
 * A tip that belongs to the page the visitor is on, or null. `shown` holds the ids already shown
 * this session so each appears once. Needs a signed-in member.
 *  - Player Cards: the member has answered no profile question (facts.profileFilled === 0).
 *  - Leaderboard: someone is ahead on goals.
 */
export const pickContextTip = ({ tab, memberName, facts, players, smartTips, shown = [], isTabAvailable = () => true }) => {
  if (!memberName) return null;
  if (tab === "player-cards" && facts?.profileFilled === 0 && !shown.includes("profile") && isTabAvailable("my-profile")) {
    const { text, enabled } = resolveSmartTip(smartTips, "profile");
    if (enabled) return { id: "profile", text: fillTemplate(text, memberName), tabId: "my-profile" };
  }
  if (tab === "leaderboard" && !shown.includes("overtake")) {
    const { text, enabled } = resolveSmartTip(smartTips, "overtake");
    const target = enabled ? findOvertakeTarget(players, memberName) : null;
    if (target) {
      return {
        id: "overtake",
        text: fillTemplate(text, memberName, { rival: target.rival, gap: goalsText(target.gap) }),
        tabId: null,
      };
    }
  }
  return null;
};
