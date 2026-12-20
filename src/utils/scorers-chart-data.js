import matchData2024 from "../data/attendance-data/2024.json";
import matchData2025 from "../data/attendance-data/2025.json";
import matchData2026 from "../data/attendance-data/2026.json";
import leaderboardData2024 from "../data/leaderboard-data/2024.json";
import { aggregateAllTimeStats } from "./leaderboard-calculations.js";
import { leaderboardData } from "./get-data.js";
import { isStatsTrackedPlayerName } from "./playerTracking.js";

const SCORERS_CHART_MODULE = "scorers-chart";

/** Extend this map when adding a new season file. */
const MATCH_DATA_BY_SEASON = {
  "2024": matchData2024,
  "2025": matchData2025,
  "2026": matchData2026,
};

/** @param {unknown} dataSeason */
function normalizeSeasonKeys(dataSeason) {
  if (Array.isArray(dataSeason) && dataSeason.length > 0) {
    return [
      ...new Set(
        dataSeason.map((s) => String(s).trim()).filter(Boolean)
      ),
    ];
  }
  if (typeof dataSeason === "string" && dataSeason.trim()) {
    return [dataSeason.trim()];
  }
  return ["2026"];
}

/** Sorted unique season keys from config (for UI + building a subset). */
export function getConfiguredScorersSeasons(dataSeason) {
  return [...normalizeSeasonKeys(dataSeason)].sort(
    (a, b) => Number(a) - Number(b)
  );
}

const LEADERBOARD_BAR_BY_SEASON = {
  "2024": leaderboardData2024,
};

/**
 * Seasons that should use leaderboard goal totals (bar chart) instead of attendance-based lines.
 * @param {string[] | undefined} seasons — from config.SCORERS_CHART.leaderboardBarSeasons
 */
export function getLeaderboardBarSeasonSet(seasons) {
  const set = new Set();
  if (Array.isArray(seasons)) {
    seasons.forEach((s) => {
      const k = String(s).trim();
      if (k && LEADERBOARD_BAR_BY_SEASON[k]) set.add(k);
    });
  }
  return set;
}

/**
 * Top-N goal scorers for one season from `leaderboard-data/{season}.json` (bar chart).
 * Same shape as {@link buildAllTimeTopScorersBarData}.
 */
export function buildSeasonLeaderboardBarData(seasonKey, topN = 10) {
  const list = LEADERBOARD_BAR_BY_SEASON[String(seasonKey)];
  if (!Array.isArray(list) || list.length === 0) return null;

  const filtered = list.filter(
    (p) =>
      p?.name &&
      String(p.name).trim().toLowerCase() !== "others" &&
      isStatsTrackedPlayerName(p.name, undefined, SCORERS_CHART_MODULE)
  );
  const sortedDesc = [...filtered].sort(
    (a, b) => (Number(b.goals) || 0) - (Number(a.goals) || 0)
  );
  const top = sortedDesc.slice(0, Math.max(1, topN));
  const ascending = [...top].sort(
    (a, b) => (Number(a.goals) || 0) - (Number(b.goals) || 0)
  );
  if (ascending.length === 0) return null;

  const maxGoals = Math.max(...ascending.map((p) => Number(p.goals) || 0));

  return {
    barData: ascending.map((p) => ({
      playerKey: p.name,
      goals: Number(p.goals) || 0,
      matches: Number(p.matches) || 0,
    })),
    topPlayers: ascending.map((p) => p.name),
    maxGoals,
    seasonKey: String(seasonKey),
  };
}

/** Parse DD/MM/YYYY from match.date (falls back to id DD-MM-YYYY). */
function parseMatchDate(match) {
  if (match?.date) {
    const parts = String(match.date).split("/").map(Number);
    if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
      const [day, month, year] = parts;
      return new Date(year, month - 1, day);
    }
  }
  if (match?.id && /^\d{2}-\d{2}-\d{4}$/.test(match.id)) {
    const [day, month, year] = match.id.split("-").map(Number);
    return new Date(year, month - 1, day);
  }
  return null;
}

/** Monday-start week id (YYYY-MM-DD of Monday), sortable. */
function mondayWeekKey(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dayNum = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dayNum}`;
}

function isOthersName(name) {
  return !name || String(name).trim().toLowerCase() === "others";
}

function collectGoalsForMatch(match) {
  /** @type {Map<string, number>} */
  const byName = new Map();
  const att = match?.attendance;
  if (!att || typeof att !== "object") return byName;
  for (const team of Object.values(att)) {
    if (!Array.isArray(team)) continue;
    for (const p of team) {
      if (!p?.name || isOthersName(p.name)) continue;
      if (!isStatsTrackedPlayerName(p.name, undefined, SCORERS_CHART_MODULE)) continue;
      const g = Number(p.goals) || 0;
      if (g <= 0) continue;
      const key = p.name;
      byName.set(key, (byName.get(key) || 0) + g);
    }
  }
  return byName;
}

/** Lowercase trimmed names on the match sheet (any attendance row), excluding "Others". */
function attendanceNamesForMatch(match) {
  /** @type {Set<string>} */
  const set = new Set();
  const att = match?.attendance;
  if (!att || typeof att !== "object") return set;
  for (const team of Object.values(att)) {
    if (!Array.isArray(team)) continue;
    for (const p of team) {
      if (!p?.name || isOthersName(p.name)) continue;
      set.add(String(p.name).trim().toLowerCase());
    }
  }
  return set;
}

function playerNameKey(name) {
  return String(name).trim().toLowerCase();
}

/** The name as written on a match sheet (tracked players only), for a case-insensitive lookup. */
function findPlayerNameOnSheets(sortedMatches, name) {
  const needle = playerNameKey(name);
  if (!needle) return null;
  for (const { m } of sortedMatches) {
    const att = m?.attendance;
    if (!att || typeof att !== "object") continue;
    for (const team of Object.values(att)) {
      if (!Array.isArray(team)) continue;
      for (const p of team) {
        if (!p?.name || isOthersName(p.name)) continue;
        if (playerNameKey(p.name) !== needle) continue;
        if (!isStatsTrackedPlayerName(p.name, undefined, SCORERS_CHART_MODULE)) continue;
        return p.name;
      }
    }
  }
  return null;
}

function playerPlayedInMatch(match, playerName) {
  return attendanceNamesForMatch(match).has(playerNameKey(playerName));
}

function playerGoalsInMatch(match, playerName) {
  const needle = playerNameKey(playerName);
  let total = 0;
  const att = match?.attendance;
  if (!att || typeof att !== "object") return 0;
  for (const team of Object.values(att)) {
    if (!Array.isArray(team)) continue;
    for (const p of team) {
      if (!p?.name || isOthersName(p.name)) continue;
      if (playerNameKey(p.name) !== needle) continue;
      total += Number(p.goals) || 0;
    }
  }
  return total;
}

/**
 * Cumulative goals after each appearance (only matches the player was on the sheet).
 * @param {{ m: object }[]} sortedMatches
 * @param {string[]} topPlayers
 */
function buildAppearanceChartData(sortedMatches, topPlayers) {
  /** @type {Map<string, { appearance: number, cumulative: number, goalsInMatch: number }[]>} */
  const seriesByPlayer = new Map(topPlayers.map((name) => [name, []]));

  for (const { m } of sortedMatches) {
    for (const player of topPlayers) {
      if (!playerPlayedInMatch(m, player)) continue;
      const goalsInMatch = playerGoalsInMatch(m, player);
      const series = seriesByPlayer.get(player);
      const prevCumulative =
        series.length > 0 ? series[series.length - 1].cumulative : 0;
      series.push({
        appearance: series.length + 1,
        cumulative: prevCumulative + goalsInMatch,
        goalsInMatch,
      });
    }
  }

  const maxAppearances = Math.max(
    0,
    ...topPlayers.map((p) => seriesByPlayer.get(p).length)
  );

  const appearanceChartData = [];
  for (let appearance = 0; appearance <= maxAppearances; appearance += 1) {
    const row = {
      appearanceLabel:
        appearance === 0 ? "0" : `Match ${appearance}`,
      appearance,
    };
    for (const player of topPlayers) {
      const series = seriesByPlayer.get(player);
      if (appearance === 0) {
        row[player] = 0;
        row[`__goalsInMatch_${player}`] = 0;
      } else if (appearance <= series.length) {
        const point = series[appearance - 1];
        row[player] = point.cumulative;
        row[`__goalsInMatch_${player}`] = point.goalsInMatch;
      } else {
        row[player] = null;
      }
    }
    appearanceChartData.push(row);
  }

  return {
    appearanceChartData,
    maxAppearances,
    seriesByPlayer,
  };
}

/**
 * Tracked players with at least one appearance in the season match list.
 * @param {{ m: object }[]} sortedMatches
 */
function collectSeasonPlayersFromMatches(sortedMatches) {
  /** @type {Map<string, string>} */
  const byKey = new Map();
  for (const { m } of sortedMatches) {
    const att = m?.attendance;
    if (!att || typeof att !== "object") continue;
    for (const team of Object.values(att)) {
      if (!Array.isArray(team)) continue;
      for (const p of team) {
        if (!p?.name || isOthersName(p.name)) continue;
        if (!isStatsTrackedPlayerName(p.name, undefined, SCORERS_CHART_MODULE)) continue;
        const key = playerNameKey(p.name);
        if (!byKey.has(key)) byKey.set(key, String(p.name).trim());
      }
    }
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b));
}

/**
 * One dot per player: goals (Y) vs matches played (X).
 * @param {{ m: object }[]} sortedMatches
 * @param {string[]} players — all season players in scope (not top-N limited)
 */
function buildEfficiencyScatterData(sortedMatches, players) {
  const clubMatchesPlayed = sortedMatches.length;

  const efficiencyScatterData = players
    .map((player) => {
      let matchesPlayed = 0;
      let goals = 0;
      for (const { m } of sortedMatches) {
        if (!playerPlayedInMatch(m, player)) continue;
        matchesPlayed += 1;
        goals += playerGoalsInMatch(m, player);
      }
      return {
        playerKey: player,
        matchesPlayed,
        goals,
        goalsPerMatch: matchesPlayed > 0 ? goals / matchesPlayed : 0,
      };
    })
    .filter((row) => row.matchesPlayed > 0)
    .sort(
      (a, b) =>
        b.goals - a.goals ||
        b.goalsPerMatch - a.goalsPerMatch ||
        a.playerKey.localeCompare(b.playerKey)
    );

  return {
    efficiencyScatterData,
    efficiencyPlayers: efficiencyScatterData.map((row) => row.playerKey),
    clubMatchesPlayed,
  };
}

/** All sheet names across every included match in a week (case-insensitive union). */
function attendanceNamesOnSheetInWeek(weekMatches) {
  /** @type {Set<string>} */
  const set = new Set();
  for (const match of weekMatches) {
    for (const n of attendanceNamesForMatch(match)) set.add(n);
  }
  return set;
}

function formatSeasonLabel(seasonKeys) {
  const sorted = [...seasonKeys].sort(
    (a, b) => Number(a) - Number(b)
  );
  if (sorted.length === 0) return "";
  if (sorted.length === 1) return sorted[0];
  return sorted.join(", ");
}

/**
 * Build cumulative weekly series for top goal scorers across one or more seasons.
 * @param {object} options
 * @param {string[] | string} [options.dataSeason] — season keys (e.g. ["2026"] or ["2025","2026"])
 * @param {number} options.topN
 * @param {string | null} [options.highlightPlayer] — a player (e.g. the logged-in member) whose line is always included, even outside the top N; returned as `highlightPlayer` when they appear in this season
 * @param {boolean} [options.trackActiveWeeks] — when true, each row gets `__activeWeeks_<player>` = cumulative weeks (so far) with at least one attendance appearance
 * @returns {{ chartData: object[], appearanceChartData: object[], efficiencyScatterData: object[], efficiencyPlayers: string[], clubMatchesPlayed: number, maxAppearances: number, topPlayers: string[], weekLabels: string[], seasonLabel: string, dataSeasons: string[] } | null}
 */
export function buildScorersChartData({
  dataSeason,
  topN = 10,
  trackActiveWeeks = false,
  seasonMatchData = null,
  highlightPlayer = null,
} = {}) {
  const seasonKeys = normalizeSeasonKeys(dataSeason);
  const allMatches = [];
  const loadedSeasons = [];

  for (const key of seasonKeys) {
    const raw = seasonMatchData?.[key] || MATCH_DATA_BY_SEASON[key];
    if (raw?.matches?.length) {
      loadedSeasons.push(key);
      allMatches.push(...raw.matches);
    }
  }

  if (allMatches.length === 0) {
    return null;
  }

  const matches = allMatches
    .filter(
      (m) =>
        m.matchPlayed &&
        !m.matchCancelled &&
        !m.isTournament
    )
    .map((m) => ({ m, t: parseMatchDate(m) }))
    .filter((x) => x.t && !Number.isNaN(x.t.getTime()))
    .sort((a, b) => a.t - b.t);

  if (matches.length === 0) return null;

  /** @type {Map<string, Map<string, number>>} weekKey -> player -> goals in week */
  const goalsByWeek = new Map();
  /** @type {Map<string, object[]>} weekKey -> matches in that week (used for active-weeks and matches-played) */
  const matchesByWeek = new Map();
  const weekOrder = [];
  const seenWeek = new Set();

  for (const { m, t } of matches) {
    const wk = mondayWeekKey(t);
    if (!seenWeek.has(wk)) {
      seenWeek.add(wk);
      weekOrder.push(wk);
    }
    if (!goalsByWeek.has(wk)) goalsByWeek.set(wk, new Map());
    const bucket = goalsByWeek.get(wk);
    for (const [name, g] of collectGoalsForMatch(m)) {
      bucket.set(name, (bucket.get(name) || 0) + g);
    }
    if (!matchesByWeek.has(wk)) matchesByWeek.set(wk, []);
    matchesByWeek.get(wk).push(m);
  }

  const totalGoals = new Map();
  for (const wk of weekOrder) {
    const b = goalsByWeek.get(wk);
    for (const [name, g] of b) {
      totalGoals.set(name, (totalGoals.get(name) || 0) + g);
    }
  }

  const topPlayers = [...totalGoals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, Math.max(1, topN))
    .map(([name]) => name);

  if (topPlayers.length === 0) return null;

  // The highlighted player always gets a line, in addition to the top N.
  const highlightKey = highlightPlayer
    ? findPlayerNameOnSheets(matches, highlightPlayer)
    : null;
  const highlightAddedExtra = Boolean(highlightKey) && !topPlayers.includes(highlightKey);
  if (highlightAddedExtra) topPlayers.push(highlightKey);

  /** @type {Record<string, number>} */
  const cumulative = Object.fromEntries(topPlayers.map((n) => [n, 0]));
  /** @type {Record<string, number>} */
  const activeWeeks = Object.fromEntries(topPlayers.map((n) => [n, 0]));
  /** @type {Record<string, number>} */
  const matchesPlayed = Object.fromEntries(topPlayers.map((n) => [n, 0]));

  const chartData = weekOrder.map((wk, idx) => {
    const row = {
      weekLabel: `Week ${idx + 1}`,
      weekKey: wk,
    };
    const b = goalsByWeek.get(wk);
    const weekMatches = matchesByWeek.get(wk) || [];
    const namesOnSheet = trackActiveWeeks
      ? attendanceNamesOnSheetInWeek(weekMatches)
      : null;
    for (const player of topPlayers) {
      const add = b.get(player) || 0;
      cumulative[player] += add;
      row[player] = cumulative[player];
      if (namesOnSheet) {
        const needle = String(player).trim().toLowerCase();
        if (namesOnSheet.has(needle)) activeWeeks[player] += 1;
        row[`__activeWeeks_${player}`] = activeWeeks[player];
      }
      for (const match of weekMatches) {
        if (playerPlayedInMatch(match, player)) matchesPlayed[player] += 1;
      }
      row[`__matchesPlayed_${player}`] = matchesPlayed[player];
    }
    return row;
  });

  const { appearanceChartData, maxAppearances } = buildAppearanceChartData(
    matches,
    topPlayers
  );
  const seasonPlayers = collectSeasonPlayersFromMatches(matches);
  const { efficiencyScatterData, efficiencyPlayers, clubMatchesPlayed } =
    buildEfficiencyScatterData(matches, seasonPlayers);

  return {
    chartData,
    appearanceChartData,
    efficiencyScatterData,
    efficiencyPlayers,
    clubMatchesPlayed,
    maxAppearances,
    topPlayers,
    highlightPlayer: highlightKey,
    highlightAddedExtra,
    weekLabels: chartData.map((r) => r.weekLabel),
    seasonLabel: formatSeasonLabel(loadedSeasons),
    dataSeasons: loadedSeasons,
  };
}

/** Line-chart tab definitions for the scorers chart (2025+ seasons). */
export const SCORERS_CHART_VIEW_DEFS = [
  {
    id: "season-week",
    configKey: "seasonWeek",
    label: "By season week",
    tabId: "scorers-line-view-season",
  },
  {
    id: "per-match",
    configKey: "perMatch",
    label: "Per match played",
    tabId: "scorers-line-view-appearance",
  },
  {
    id: "efficiency",
    configKey: "efficiency",
    label: "Efficiency snapshot",
    tabId: "scorers-line-view-efficiency",
  },
];

/**
 * @param {object | undefined} chartCfg — config.SCORERS_CHART
 */
export function getScorersChartViewOptions(chartCfg = {}) {
  const views = chartCfg.chartViews || {};
  const enabled = SCORERS_CHART_VIEW_DEFS.filter(
    (def) => views[def.configKey] !== false
  );
  return enabled.length > 0 ? enabled : [SCORERS_CHART_VIEW_DEFS[0]];
}

/**
 * @param {object | undefined} chartCfg — config.SCORERS_CHART
 */
export function resolveDefaultScorersChartView(chartCfg = {}) {
  const enabled = getScorersChartViewOptions(chartCfg);
  const preferred = String(chartCfg.defaultChartView || "").trim();
  const byId = enabled.find((def) => def.id === preferred);
  if (byId) return byId.id;
  const byKey = enabled.find((def) => def.configKey === preferred);
  if (byKey) return byKey.id;
  return enabled[0].id;
}

/**
 * Top-N career goal scorers from aggregated leaderboard stats.
 * @param {number} topN
 * @param {Record<string, object[]> | null | undefined} sourceData — per-season rows; defaults to bundled JSON
 */
export function buildAllTimeTopScorersBarData(topN = 10, sourceData = null) {
  const players = aggregateAllTimeStats(sourceData ?? leaderboardData, SCORERS_CHART_MODULE);
  const filtered = players.filter(
    (p) => p?.name && String(p.name).trim().toLowerCase() !== "others"
  );
  const sortedDesc = [...filtered].sort(
    (a, b) => (Number(b.goals) || 0) - (Number(a.goals) || 0)
  );
  const top = sortedDesc.slice(0, Math.max(1, topN));
  const ascending = [...top].sort(
    (a, b) => (Number(a.goals) || 0) - (Number(b.goals) || 0)
  );
  if (ascending.length === 0) return null;

  const maxGoals = Math.max(...ascending.map((p) => Number(p.goals) || 0));

  return {
    barData: ascending.map((p) => ({
      playerKey: p.name,
      goals: Number(p.goals) || 0,
      matches: Number(p.matches) || 0,
    })),
    topPlayers: ascending.map((p) => p.name),
    maxGoals,
  };
}
