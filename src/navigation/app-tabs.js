import { config } from "../leaderboard-config.js";
import { APP_TAB_IDS } from "./app-tab-ids.js";

export { APP_TAB_IDS, APP_TAB_LABELS } from "./app-tab-ids.js";

export const TAB_QUERY_PARAM = "tab";

/** Legacy / shared links that use a different tab id. */
export const TAB_ALIASES = {
  "match-entry": "admins-corner",
};

const isAdminsCornerEnabled = () => Boolean(config.MATCH_ENTRY?.enabled);

function getDefaultAppTabId() {
  const enabled = getEnabledAppTabIds();
  if (enabled.length > 0) return enabled[0];
  return "leaderboard";
}

export function getNavItems() {
  return [
    {
      group: "Stats",
      items: [
        {
          id: "leaderboard",
          label: "Leaderboard",
          icon: "📊",
          enabled: config.STATS_LEADERBOARD?.enabled !== false,
        },
        { id: "insights", label: "Insights", icon: "📈", enabled: config.INSIGHTS?.enabled },
        { id: "scoring-trends", label: "Trends", icon: "📉", enabled: config.SCORING_TRENDS?.enabled },
        {
          id: "scorers-chart",
          label: "Scorers chart",
          icon: "🎯",
          enabled: config.SCORERS_CHART?.enabled,
        },
        { id: "fun-stats", label: "Fun Stats", icon: "🎲", enabled: config.FUN_STATS?.enabled },
        { id: "annual-awards", label: "Annual Awards", icon: "🏅", enabled: config.ANNUAL_AWARDS?.enabled },
        { id: "h2h", label: "Head to Head", icon: "⚔️", enabled: config.H2H?.enabled },
        { id: "mvp-leaderboard", label: "MVP Leaderboard", icon: "🏆", enabled: config.MVP_LEADERBOARD?.enabled },
        { id: "defenders-corner", label: "Defenders Corner", icon: "🛡️", enabled: config.DEFENDERS_CORNER?.enabled },
        { id: "hall-of-fame", label: "Hall of Fame", icon: "⭐", enabled: config.HALL_OF_FAME?.enabled },
        {
          id: "outstanding-scoring",
          label: "Outstanding scoring",
          icon: "🌟",
          enabled: config.OUTSTANDING_SCORING?.enabled,
        },
        {
          id: "og-leaders",
          label: "OG leaders",
          icon: "😅",
          enabled: config.OG_LEADERS?.enabled,
        },
      ],
    },
    {
      group: "Attendance",
      items: [
        { id: "attendance", label: "Leaderboard", icon: "📅", enabled: config.ATTENDANCE?.enabled },
        { id: "weekly-tracker", label: "Weekly Tracker", icon: "🗓️", enabled: config.ATTENDANCE?.TRACKER?.enabled },
        { id: "weekly-teams", label: "Weekly Teams", icon: "👥", enabled: config.WEEKLY_TEAMS?.enabled },
        {
          id: "who-plays-where",
          label: "Who plays where ?",
          icon: "🧭",
          enabled: config.WHO_PLAYS_WHERE?.enabled,
        },
      ],
    },
    {
      group: "Team",
      items: [
        { id: "midweek-roster", label: "Midweek", icon: "🌙", enabled: true },
        { id: "weekend-roster", label: "Weekend", icon: "☀️", enabled: true },
        { id: "inactive-players", label: "Inactive", icon: "💤", enabled: true },
        { id: "onloan-roster", label: "On Loan", icon: "🔄", enabled: true },
      ],
    },
    {
      group: "Admin",
      items: [
        { id: "admins-corner", label: "Admins Corner", icon: "🛠️", enabled: isAdminsCornerEnabled() },
      ],
    },
    {
      group: "Tools",
      items: [
        { id: "create-lineup", label: "Create Lineup", icon: "⚽", enabled: config.CREATE_LINEUP?.enabled },
      ],
    },
  ];
}

export function getEnabledAppTabIds() {
  return getNavItems()
    .flatMap((group) => group.items)
    .filter((item) => item.enabled)
    .map((item) => item.id);
}

export function normalizeTabId(raw) {
  if (raw == null || raw === "") return null;
  const id = String(raw).trim();
  return TAB_ALIASES[id] || id;
}

export function resolveAppTabFromLocation(search = window.location.search) {
  const params = new URLSearchParams(search);
  const requested = normalizeTabId(params.get(TAB_QUERY_PARAM));
  const fallback = getDefaultAppTabId();
  if (!requested) return fallback;

  const enabled = new Set(getEnabledAppTabIds());
  if (enabled.has(requested)) return requested;
  return fallback;
}

export function buildAppTabUrl(tabId, baseUrl = window.location.href) {
  const url = new URL(baseUrl);
  const normalized = normalizeTabId(tabId) || getDefaultAppTabId();
  url.searchParams.set(TAB_QUERY_PARAM, normalized);
  return url.toString();
}

export function setAppTabInUrl(tabId, { replace = true } = {}) {
  const next = buildAppTabUrl(tabId);
  const normalized = normalizeTabId(tabId) || getDefaultAppTabId();
  if (replace) {
    window.history.replaceState({ appTab: normalized }, "", next);
  } else {
    window.history.pushState({ appTab: normalized }, "", next);
  }
}

export function ensureAppTabInUrl(tabId = resolveAppTabFromLocation()) {
  const params = new URLSearchParams(window.location.search);
  const current = normalizeTabId(params.get(TAB_QUERY_PARAM));
  const normalized = normalizeTabId(tabId) || getDefaultAppTabId();
  if (current === normalized) return;
  setAppTabInUrl(normalized, { replace: true });
}

/** Default per-tab bypass map (all tabs listed for admin overrides). */
export function buildDefaultTrackingBypassByTab(defaultValue = false) {
  return Object.fromEntries(APP_TAB_IDS.map((id) => [id, defaultValue]));
}