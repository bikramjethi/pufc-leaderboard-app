import { config } from "../leaderboard-config.js";
import { APP_TAB_IDS } from "./app-tab-ids.js";

export { APP_TAB_IDS, APP_TAB_LABELS } from "./app-tab-ids.js";

export const TAB_QUERY_PARAM = "tab";
export const ADMIN_VIEW_OVERRIDE_STORAGE_KEY = "pufc-admin-view-override";
export const ADMIN_VIEW_OVERRIDE_EVENT = "pufc:admin-view-override-changed";

/** Legacy / shared links that use a different tab id. */
export const TAB_ALIASES = {
  "match-entry": "admins-corner",
};

const isAdminsCornerEnabled = () => Boolean(config.MATCH_ENTRY?.enabled);

export function isAdminViewOverrideEnabled() {
  if (typeof window === "undefined") return false;
  return window.sessionStorage.getItem(ADMIN_VIEW_OVERRIDE_STORAGE_KEY) === "1";
}

export function setAdminViewOverrideEnabled(enabled) {
  if (typeof window === "undefined") return;
  if (enabled) {
    window.sessionStorage.setItem(ADMIN_VIEW_OVERRIDE_STORAGE_KEY, "1");
  } else {
    window.sessionStorage.removeItem(ADMIN_VIEW_OVERRIDE_STORAGE_KEY);
  }
  window.dispatchEvent(
    new CustomEvent(ADMIN_VIEW_OVERRIDE_EVENT, { detail: { enabled: Boolean(enabled) } })
  );
}

function getDefaultAppTabId({ adminOverride = false } = {}) {
  const enabled = getEnabledAppTabIds({ adminOverride });
  if (enabled.length > 0) return enabled[0];
  return "leaderboard";
}

/**
 * The sidebar, grouped by what people come for. Grouping is only layout: whether a tab shows is
 * decided per tab id (config flag here, then member-only / staff-only checks in App.jsx), so moving
 * a tab between groups never changes who can open it. Leaderboard stays first: the first enabled
 * item is the default landing tab.
 */
export function getNavItems({ adminOverride = false } = {}) {
  const isEnabled = (value) => (adminOverride ? true : value);
  return [
    {
      group: "Stats",
      items: [
        {
          id: "leaderboard",
          label: "Leaderboard",
          icon: "📊",
          enabled: isEnabled(config.STATS_LEADERBOARD?.enabled !== false),
        },
        { id: "mvp-leaderboard", label: "MVP Leaderboard", icon: "🏆", enabled: isEnabled(config.MVP_LEADERBOARD?.enabled) },
        { id: "defenders-corner", label: "Defenders Corner", icon: "🛡️", enabled: isEnabled(config.DEFENDERS_CORNER?.enabled) },
        {
          id: "outstanding-scoring",
          label: "Outstanding scoring",
          icon: "🌟",
          enabled: isEnabled(config.OUTSTANDING_SCORING?.enabled),
        },
        {
          id: "og-leaders",
          label: "OG leaders",
          icon: "😅",
          enabled: isEnabled(config.OG_LEADERS?.enabled),
        },
      ],
    },
    {
      group: "Community",
      items: [
        { id: "feed", label: "Feed", icon: "💬", enabled: isEnabled(Boolean(config.FEED?.enabled)) },
        { id: "player-cards", label: "Profile Cards", icon: "🃏", enabled: isEnabled(Boolean(config.PLAYER_CARDS?.enabled)) },
        { id: "members-with-logins", label: "Members with logins", icon: "🔑", enabled: true },
        { id: "fifa-cards", label: "FIFA Cards", icon: "🎴", enabled: isEnabled(Boolean(config.FIFA_CARDS?.enabled)) },
        // Members only: App.jsx hides it unless a member is logged in.
        { id: "rate-teammates", label: "Rate Teammates", icon: "📝", enabled: isEnabled(Boolean(config.RATE_TEAMMATES?.enabled)) },
        // Members only: App.jsx hides it unless a member is logged in.
        { id: "my-profile", label: "My Profile", icon: "🙋", enabled: true },
        { id: "badge-library", label: "Badge Library", icon: "📚", enabled: isEnabled(Boolean(config.BADGE_LIBRARY?.enabled)) },
      ],
    },
    {
      group: "Analysis",
      items: [
        { id: "insights", label: "Insights", icon: "📈", enabled: isEnabled(config.INSIGHTS?.enabled) },
        { id: "scoring-trends", label: "Trends", icon: "📉", enabled: isEnabled(config.SCORING_TRENDS?.enabled) },
        {
          id: "scorers-chart",
          label: "Scorers chart",
          icon: "🎯",
          enabled: isEnabled(config.SCORERS_CHART?.enabled),
        },
        { id: "h2h", label: "Head to Head", icon: "⚔️", enabled: isEnabled(config.H2H?.enabled) },
        { id: "fun-stats", label: "Fun Stats", icon: "🎲", enabled: isEnabled(config.FUN_STATS?.enabled) },
      ],
    },
    {
      group: "Awards",
      items: [
        { id: "annual-awards", label: "Annual Awards", icon: "🏅", enabled: isEnabled(config.ANNUAL_AWARDS?.enabled) },
        // Registered as always on so ?tab= links resolve; App.jsx shows it only while a season's tab
        // switch is on (read from the database).
        { id: "yearly-awards", label: "Yearly Awards", icon: "🎖️", enabled: true },
        // Registered as always on so ?tab= links resolve; App.jsx shows it only while the season's
        // voting-tab switch is on (read from the database) and a member is signed in.
        { id: "ballon-dor-vote", label: "Vote for your Ballon d'Or", icon: "🗳️", enabled: true },
        // Same for the public results page (guests included), switched on separately.
        { id: "ballon-dor-results", label: "Ballon d'Or results", icon: "🏆", enabled: true },
        { id: "hall-of-fame", label: "Hall of Fame", icon: "⭐", enabled: isEnabled(config.HALL_OF_FAME?.enabled) },
      ],
    },
    {
      group: "Attendance",
      items: [
        { id: "attendance", label: "Leaderboard", icon: "📅", enabled: isEnabled(config.ATTENDANCE?.enabled) },
        { id: "weekly-tracker", label: "Weekly Tracker", icon: "🗓️", enabled: isEnabled(config.ATTENDANCE?.TRACKER?.enabled) },
      ],
    },
    {
      group: "Squad",
      items: [
        { id: "weekly-teams", label: "Weekly Teams", icon: "👥", enabled: isEnabled(config.WEEKLY_TEAMS?.enabled) },
        {
          id: "who-plays-where",
          label: "Who plays where ?",
          icon: "🧭",
          enabled: isEnabled(config.WHO_PLAYS_WHERE?.enabled),
        },
        { id: "create-lineup", label: "Create Lineup", icon: "⚽", enabled: isEnabled(config.CREATE_LINEUP?.enabled) },
        { id: "midweek-roster", label: "Midweek Roster", icon: "🌙", enabled: true },
        { id: "weekend-roster", label: "Weekend Roster", icon: "☀️", enabled: true },
        { id: "inactive-players", label: "Inactive Players", icon: "💤", enabled: true },
        { id: "onloan-roster", label: "On Loan", icon: "🔄", enabled: true },
      ],
    },
    {
      group: "Admin",
      items: [
        { id: "admins-corner", label: "Admins Corner", icon: "🛠️", enabled: isEnabled(isAdminsCornerEnabled()) },
      ],
    },
  ];
}

export function getEnabledAppTabIds({ adminOverride = false } = {}) {
  return getNavItems({ adminOverride })
    .flatMap((group) => group.items)
    .filter((item) => item.enabled)
    .map((item) => item.id);
}

export function normalizeTabId(raw) {
  if (raw == null || raw === "") return null;
  const id = String(raw).trim();
  return TAB_ALIASES[id] || id;
}

export function resolveAppTabFromLocation(
  search = window.location.search,
  { adminOverride = isAdminViewOverrideEnabled() } = {}
) {
  const params = new URLSearchParams(search);
  const requested = normalizeTabId(params.get(TAB_QUERY_PARAM));
  const fallback = getDefaultAppTabId({ adminOverride });
  if (!requested) return fallback;

  const enabled = new Set(getEnabledAppTabIds({ adminOverride }));
  if (enabled.has(requested)) return requested;
  return fallback;
}

export function buildAppTabUrl(
  tabId,
  baseUrl = window.location.href,
  { adminOverride = isAdminViewOverrideEnabled() } = {}
) {
  const url = new URL(baseUrl);
  const normalized = normalizeTabId(tabId) || getDefaultAppTabId({ adminOverride });
  url.searchParams.set(TAB_QUERY_PARAM, normalized);
  return url.toString();
}

export function setAppTabInUrl(
  tabId,
  { replace = true, adminOverride = isAdminViewOverrideEnabled() } = {}
) {
  const next = buildAppTabUrl(tabId, window.location.href, { adminOverride });
  const normalized = normalizeTabId(tabId) || getDefaultAppTabId({ adminOverride });
  if (replace) {
    window.history.replaceState({ appTab: normalized }, "", next);
  } else {
    window.history.pushState({ appTab: normalized }, "", next);
  }
}

export function ensureAppTabInUrl(
  tabId = resolveAppTabFromLocation(window.location.search, {
    adminOverride: isAdminViewOverrideEnabled(),
  }),
  { adminOverride = isAdminViewOverrideEnabled() } = {}
) {
  const params = new URLSearchParams(window.location.search);
  const current = normalizeTabId(params.get(TAB_QUERY_PARAM));
  const normalized = normalizeTabId(tabId) || getDefaultAppTabId({ adminOverride });
  if (current === normalized) return;
  setAppTabInUrl(normalized, { replace: true, adminOverride });
}

/** Default per-tab bypass map (all tabs listed for admin overrides). */
export function buildDefaultTrackingBypassByTab(defaultValue = false) {
  return Object.fromEntries(APP_TAB_IDS.map((id) => [id, defaultValue]));
}