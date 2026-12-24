import { Select } from "../ui/index.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { config } from "../../leaderboard-config.js";
import { fetchSeasonMatches } from "../../services/supabase/data";
import { fetchAllTimeLeaderboardSource, leaderboardData } from "../../utils/get-data.js";
import { useRemoteSeasonResource } from "../../hooks/useRemoteSeasonResource.js";
import { DataSourceBadge } from "../data-source-badge/DataSourceBadge";
import { LoadingShell } from "../loading-shell/LoadingShell";
import {
  buildAllTimeTopScorersBarData,
  buildScorersChartData,
  buildSeasonLeaderboardBarData,
  getConfiguredScorersSeasons,
  getLeaderboardBarSeasonSet,
  getScorersChartViewOptions,
  resolveDefaultScorersChartView,
} from "../../utils/scorers-chart-data.js";
import { getDisplayName } from "../../utils/playerDisplayName.js";
import { normalizeName } from "../../utils/member-match.js";
import "./ScorersChart.css";

/** Distinct strokes that read well on dark and light shells */
const PLAYER_STROKES = [
  "#22d3ee",
  "#c084fc",
  "#fb7185",
  "#fbbf24",
  "#4ade80",
  "#60a5fa",
  "#f97316",
  "#2dd4bf",
  "#e879f9",
  "#a3e635",
];

/** The logged-in member's own line, dot and legend chip. */
const HIGHLIGHT_STROKE = "var(--gold)";

const isSamePlayer = (a, b) => Boolean(b) && normalizeName(a) === normalizeName(b);

const SCOPE_ALL_TIME = "all-time";
const LINE_VIEW_SEASON = "season-week";
const LINE_VIEW_APPEARANCE = "per-match";
const LINE_VIEW_EFFICIENCY = "efficiency";

function defaultScopeFromConfig() {
  const s = getConfiguredScorersSeasons(config.SCORERS_CHART?.dataSeason);
  return s.length ? s[s.length - 1] : SCOPE_ALL_TIME;
}

function LineChartTooltip({
  active,
  payload,
  label,
  hiddenPlayers,
  showActiveWeeks,
  appearanceMode = false,
  highlightPlayer = null,
  showMatchesPlayed = true,
}) {
  if (!active || !payload?.length) return null;
  const hidden = hiddenPlayers ?? new Set();
  const rows = [...payload]
    .filter(
      (p) =>
        typeof p.value === "number" &&
        p.dataKey != null &&
        !hidden.has(String(p.dataKey))
    )
    .sort((a, b) => b.value - a.value);
  if (rows.length === 0) return null;

  return (
    <div className="scorers-chart-tooltip">
      <div className="scorers-chart-tooltip__title">{label}</div>
      <ul className="scorers-chart-tooltip__list">
        {rows.map((p) => {
          const full = p.payload;
          const dk = String(p.dataKey);
          const aw =
            showActiveWeeks === true
              ? full?.[`__activeWeeks_${dk}`]
              : undefined;
          const awLabel =
            typeof aw === "number"
              ? ` · ${aw} active ${aw === 1 ? "week" : "weeks"}`
              : null;
          const goalsInMatch = full?.[`__goalsInMatch_${dk}`];
          const matchGoalsLabel =
            appearanceMode && typeof goalsInMatch === "number"
              ? ` · +${goalsInMatch} this match`
              : null;
          const matchesPlayedCount = full?.[`__matchesPlayed_${dk}`];
          const matchesPlayedLabel =
            showMatchesPlayed && !appearanceMode && typeof matchesPlayedCount === "number"
              ? ` (${matchesPlayedCount} ${matchesPlayedCount === 1 ? "match" : "matches"})`
              : null;
          return (
            <li key={dk} className="scorers-chart-tooltip__item">
              <span
                className="scorers-chart-tooltip__swatch"
                style={{ background: p.color }}
                aria-hidden
              />
              <span
                className={`scorers-chart-tooltip__name${dk === highlightPlayer ? " is-you" : ""}`}
              >
                {getDisplayName(p.dataKey)}
                {dk === highlightPlayer ? " (you)" : ""}
              </span>
              <span className="scorers-chart-tooltip__value">
                {p.value}
                <span className="scorers-chart-tooltip__suffix"> goals</span>
                {matchesPlayedLabel ? (
                  <span className="scorers-chart-tooltip__meta">
                    {matchesPlayedLabel}
                  </span>
                ) : null}
                {matchGoalsLabel ? (
                  <span className="scorers-chart-tooltip__meta">
                    {matchGoalsLabel}
                  </span>
                ) : null}
                {awLabel ? (
                  <span className="scorers-chart-tooltip__meta">
                    {awLabel}
                  </span>
                ) : null}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function BarGoalsTooltip({ active, payload, suffixText }) {
  if (!active || !payload?.length) return null;
  const row = payload[0];
  const name = row?.payload?.playerKey;
  if (name == null) return null;
  const matches = Number(row?.payload?.matches) || 0;
  return (
    <div className="scorers-chart-tooltip scorers-chart-tooltip--bar">
      <div className="scorers-chart-tooltip__title">
        {getDisplayName(name)}
      </div>
      <p className="scorers-chart-bar-tooltip__stat">
        <span className="scorers-chart-bar-tooltip__value">{row.value}</span>
        <span className="scorers-chart-bar-tooltip__suffix">
          {" "}
          {suffixText || "career goals · all seasons"}
        </span>
        {matches > 0 ? (
          <span className="scorers-chart-bar-tooltip__games">
            {" "}
            ({matches} {matches === 1 ? "game" : "games"})
          </span>
        ) : null}
      </p>
    </div>
  );
}

function EfficiencyScatterTooltip({ active, payload, highlightPlayer = null }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row?.playerKey) return null;
  const gpg =
    row.matchesPlayed > 0
      ? (row.goalsPerMatch ?? row.goals / row.matchesPlayed).toFixed(2)
      : "0.00";
  return (
    <div className="scorers-chart-tooltip scorers-chart-tooltip--scatter">
      <div className="scorers-chart-tooltip__title">
        {getDisplayName(row.playerKey)}
        {isSamePlayer(row.playerKey, highlightPlayer) ? " (you)" : ""}
      </div>
      <ul className="scorers-chart-tooltip__list scorers-chart-tooltip__list--scatter">
        <li className="scorers-chart-tooltip__stat-row">
          <span className="scorers-chart-tooltip__stat-label">Goals</span>
          <span className="scorers-chart-tooltip__value">{row.goals}</span>
        </li>
        <li className="scorers-chart-tooltip__stat-row">
          <span className="scorers-chart-tooltip__stat-label">Matches played</span>
          <span className="scorers-chart-tooltip__value">{row.matchesPlayed}</span>
        </li>
        <li className="scorers-chart-tooltip__stat-row">
          <span className="scorers-chart-tooltip__stat-label">Goals per match</span>
          <span className="scorers-chart-tooltip__value">{gpg}</span>
        </li>
      </ul>
    </div>
  );
}

function PlayerLegend({ topPlayers, hiddenPlayers, onToggle, onShowAll, highlightPlayer = null }) {
  const hiddenCount = hiddenPlayers.size;
  return (
    <div className="scorers-chart__legend">
      <p className="scorers-chart__legend-hint">
        Click a name to add or remove them from the chart
      </p>
      <ul className="scorers-chart__legend-list" role="list">
        {topPlayers.map((player, i) => {
          const hidden = hiddenPlayers.has(player);
          const isYou = isSamePlayer(player, highlightPlayer);
          const color = isYou ? HIGHLIGHT_STROKE : PLAYER_STROKES[i % PLAYER_STROKES.length];
          return (
            <li key={player}>
              <button
                type="button"
                className={`scorers-chart__legend-chip${hidden ? " is-hidden" : ""}${isYou ? " is-you" : ""}`}
                onClick={() => onToggle(player)}
                aria-pressed={!hidden}
                aria-label={
                  hidden
                    ? `Show ${getDisplayName(player)} on chart`
                    : `Hide ${getDisplayName(player)} from chart`
                }
              >
                <span
                  className="scorers-chart__legend-chip-swatch"
                  style={{
                    background: color,
                    opacity: hidden ? 0.35 : 1,
                  }}
                  aria-hidden
                />
                <span className="scorers-chart__legend-chip-label">
                  {getDisplayName(player)}
                  {isYou ? " (you)" : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {hiddenCount > 0 ? (
        <button
          type="button"
          className="scorers-chart__legend-reset"
          onClick={onShowAll}
        >
          Show all ({topPlayers.length})
        </button>
      ) : null}
    </div>
  );
}

const isScorersSeasonRemote = (season) => Boolean(config.SUPABASE?.enabled) && Number(season) >= 2026;
const fetchScorersSeasonEnvelope = (season) =>
  fetchSeasonMatches(season).then((rows) => ({ matches: rows }));

export function ScorersChart({ memberName = null }) {
  const chartCfg = config.SCORERS_CHART || {};
  const topN = chartCfg.topN ?? 10;

  const configuredSeasons = useMemo(
    () => getConfiguredScorersSeasons(chartCfg.dataSeason),
    [chartCfg.dataSeason]
  );
  const leaderboardBarSeasons = useMemo(
    () => getLeaderboardBarSeasonSet(chartCfg.leaderboardBarSeasons),
    [chartCfg.leaderboardBarSeasons]
  );
  const seasonsSig = configuredSeasons.join(",");
  const skipFirstSeasonsEffect = useRef(true);

  const [scope, setScope] = useState(defaultScopeFromConfig);
  const enabledChartViews = useMemo(
    () => getScorersChartViewOptions(chartCfg),
    [chartCfg.chartViews]
  );
  const defaultChartView = useMemo(
    () => resolveDefaultScorersChartView(chartCfg),
    [chartCfg.chartViews, chartCfg.defaultChartView]
  );
  const [lineView, setLineView] = useState(defaultChartView);
  const allTimeSeasons = useMemo(
    () => (config.STATS_LEADERBOARD?.seasons || ["2024", "2025", "2026"]).map(String),
    []
  );
  const { dataBySeason: remoteSeasonMatchData, isLoading: isScopedMatchesLoading } = useRemoteSeasonResource({
    seasons: configuredSeasons,
    isSeasonRemote: isScorersSeasonRemote,
    fetcher: fetchScorersSeasonEnvelope,
  });
  const [allTimeLeaderboardBySeason, setAllTimeLeaderboardBySeason] = useState(null);
  const [allTimeSourceMap, setAllTimeSourceMap] = useState({});

  useEffect(() => {
    if (skipFirstSeasonsEffect.current) {
      skipFirstSeasonsEffect.current = false;
      return;
    }
    const latest =
      configuredSeasons[configuredSeasons.length - 1] ?? SCOPE_ALL_TIME;
    setScope(latest);
  }, [seasonsSig, configuredSeasons]);

  useEffect(() => {
    if (scope === SCOPE_ALL_TIME) return;
    if (!configuredSeasons.includes(scope)) {
      const latest =
        configuredSeasons[configuredSeasons.length - 1] ?? SCOPE_ALL_TIME;
      setScope(latest);
    }
  }, [scope, configuredSeasons]);

  useEffect(() => {
    fetchAllTimeLeaderboardSource(allTimeSeasons)
      .then(({ dataMap, sourceMap }) => {
        setAllTimeLeaderboardBySeason(dataMap);
        setAllTimeSourceMap(sourceMap);
      })
      .catch(() => {
        setAllTimeLeaderboardBySeason(null);
        setAllTimeSourceMap({});
      });
  }, [allTimeSeasons]);

  const isAllTime = scope === SCOPE_ALL_TIME;
  const usesLeaderboardBar =
    !isAllTime && leaderboardBarSeasons.has(String(scope));

  const dataSeasonForBuild = useMemo(() => {
    if (isAllTime) return [];
    return [scope];
  }, [scope, isAllTime]);

  const trackActiveWeeks = useMemo(() => {
    if (isAllTime || usesLeaderboardBar) return false;
    if (chartCfg.showRosterAbsence !== true) return false;
    const seasons = chartCfg.rosterAbsenceSeasons;
    if (!Array.isArray(seasons) || seasons.length === 0) return false;
    const allowed = new Set(seasons.map((s) => String(s).trim()));
    return allowed.has(String(scope));
  }, [
    isAllTime,
    chartCfg.showRosterAbsence,
    chartCfg.rosterAbsenceSeasons,
    scope,
    usesLeaderboardBar,
  ]);

  const built = useMemo(() => {
    if (isAllTime || usesLeaderboardBar) return null;
    return buildScorersChartData({
      dataSeason: dataSeasonForBuild,
      topN,
      trackActiveWeeks,
      seasonMatchData: remoteSeasonMatchData,
      highlightPlayer: memberName,
    });
  }, [isAllTime, usesLeaderboardBar, dataSeasonForBuild, topN, trackActiveWeeks, remoteSeasonMatchData, memberName]);

  const barBuilt = useMemo(() => {
    if (!isAllTime) return null;
    const source = allTimeLeaderboardBySeason ?? leaderboardData;
    return buildAllTimeTopScorersBarData(topN, source);
  }, [isAllTime, topN, allTimeLeaderboardBySeason]);

  const leaderboardBarBuilt = useMemo(() => {
    if (!usesLeaderboardBar) return null;
    return buildSeasonLeaderboardBarData(scope, topN);
  }, [usesLeaderboardBar, scope, topN]);

  const isBarChartView = isAllTime || usesLeaderboardBar;
  const seasonBarView = isAllTime ? barBuilt : leaderboardBarBuilt;

  const topPlayersKey = isAllTime
    ? barBuilt?.topPlayers?.join("\0") ?? ""
    : usesLeaderboardBar
      ? leaderboardBarBuilt?.topPlayers?.join("\0") ?? ""
      : built?.topPlayers?.join("\0") ?? "";
  const efficiencyPlayersKey = built?.efficiencyPlayers?.join("\0") ?? "";
  const hasRemoteForScope =
    scope !== SCOPE_ALL_TIME &&
    Array.isArray(remoteSeasonMatchData?.[String(scope)]?.matches);
  const scorersChartSource = useMemo(() => {
    if (scope === SCOPE_ALL_TIME) {
      const sources = new Set(Object.values(allTimeSourceMap));
      if (sources.size === 0) return "json-fallback";
      if (sources.size === 1) return [...sources][0];
      return "mixed";
    }
    if (usesLeaderboardBar) return "json-fallback";
    if (hasRemoteForScope) return "supabase";
    if (Number(scope) >= 2026 && allTimeSourceMap[String(scope)] === "supabase") {
      return "supabase";
    }
    return "json-fallback";
  }, [scope, allTimeSourceMap, hasRemoteForScope, usesLeaderboardBar]);

  const [hiddenPlayers, setHiddenPlayers] = useState(() => new Set());

  useEffect(() => {
    setHiddenPlayers(new Set());
  }, [topPlayersKey, efficiencyPlayersKey, scope]);

  useEffect(() => {
    setLineView(defaultChartView);
  }, [scope, defaultChartView]);

  useEffect(() => {
    if (enabledChartViews.some((view) => view.id === lineView)) return;
    setLineView(defaultChartView);
  }, [enabledChartViews, lineView, defaultChartView]);

  const togglePlayer = useCallback((name) => {
    setHiddenPlayers((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }, []);

  const showAllPlayers = useCallback(() => {
    setHiddenPlayers(new Set());
  }, []);

  const selectOptions = useMemo(() => {
    const opts = [{ value: SCOPE_ALL_TIME, label: "All-time (club totals)" }];
    configuredSeasons.forEach((y) => {
      opts.push({ value: y, label: `${y} season` });
    });
    return opts;
  }, [configuredSeasons]);

  const isCurrentScopeLoading = isAllTime
    ? allTimeLeaderboardBySeason === null
    : usesLeaderboardBar
      ? false
      : isScopedMatchesLoading;

  if (isCurrentScopeLoading) {
    return (
      <div className="scorers-chart">
        <LoadingShell label="Loading scorers chart..." minHeight={360} />
      </div>
    );
  }

  if (isBarChartView) {
    if (!seasonBarView?.barData?.length) {
      return (
        <div className="scorers-chart scorers-chart--empty">
          <p>No scorer data available for this view.</p>
        </div>
      );
    }
  } else if (!built) {
    return (
      <div className="scorers-chart scorers-chart--empty">
        <p>No scorer data available for this configuration.</p>
      </div>
    );
  }

  if (isBarChartView && seasonBarView) {
    const { barData, topPlayers, maxGoals } = seasonBarView;
    const yMax = Math.max(1, Math.ceil(maxGoals * 1.12));
    const barTitle = isAllTime
      ? "All-time top scorers"
      : `${scope} season top scorers`;
    const barSubtitle = isAllTime
      ? `Top ${topPlayers.length} career goals in PUFC · Bars left → right from lowest to highest in this group`
      : `Top ${topPlayers.length} goals · from leaderboard totals · Bars left → right from lowest to highest in this group`;
    const barBadge = isAllTime ? "Club records" : "Leaderboard totals";
    const barTooltipSuffix = isAllTime
      ? "career goals · all seasons"
      : `season goals · leaderboard-data/${scope}.json`;
    const barFooter = isAllTime ? (
      <>
        Career totals from stats leaderboard · 2026 from Supabase when configured ·
        2025 and earlier from bundled JSON (excluding &quot;Others&quot;).
      </>
    ) : (
      <>
        Season goal totals from <code>leaderboard-data/{scope}.json</code>{" "}
        (tracked players only). Weekly line chart is not used for {scope}{" "}
        because match-level scorer rows in attendance are incomplete for that
        year.
      </>
    );

    return (
      <div className="scorers-chart">
        <DataSourceBadge source={scorersChartSource} context="Scorers Chart" />
        <header className="scorers-chart__header">
          <div className="scorers-chart__headline">
            <h2 className="scorers-chart__title scorers-chart__title--bar">
              {barTitle}
            </h2>
            <p className="scorers-chart__subtitle">{barSubtitle}</p>
          </div>
          <div className="scorers-chart__badge" aria-hidden>
            <span className="scorers-chart__badge-glow" />
            <span className="scorers-chart__badge-inner">{barBadge}</span>
          </div>
        </header>

        <div className="scorers-chart__season-bar scoring-trends-year-selector">
          <label htmlFor="scorers-chart-season-scope">View</label>
          <div className="select-wrapper">
            <Select
              id="scorers-chart-season-scope"
              value={scope}
              onChange={(e) => setScope(e.target.value)}
            >
              {selectOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="scorers-chart__canvas-wrap scorers-chart__canvas-wrap--bar">
          <div className="scorers-chart__grid-bg" aria-hidden />
          <ResponsiveContainer width="100%" height={480} debounce={50}>
            <BarChart
              data={barData}
              margin={{ top: 28, right: 12, left: 4, bottom: 88 }}
            >
              <defs>
                <filter
                  id="scorers-bar-glow"
                  x="-20%"
                  y="-20%"
                  width="140%"
                  height="140%"
                >
                  <feGaussianBlur stdDeviation="2" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                {barData.map((_, i) => (
                  <linearGradient
                    key={`g-${i}`}
                    id={`scorers-bar-grad-${i}`}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor={PLAYER_STROKES[i % PLAYER_STROKES.length]}
                      stopOpacity={1}
                    />
                    <stop
                      offset="100%"
                      stopColor={PLAYER_STROKES[i % PLAYER_STROKES.length]}
                      stopOpacity={0.35}
                    />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid
                stroke="var(--scorers-chart-grid)"
                strokeDasharray="4 10"
                vertical={false}
              />
              <XAxis
                dataKey="playerKey"
                type="category"
                tick={{
                  fill: "var(--scorers-chart-axis)",
                  fontSize: 10,
                }}
                tickLine={false}
                axisLine={{ stroke: "var(--scorers-chart-axis-line)" }}
                tickFormatter={(v) => getDisplayName(v)}
                interval={0}
                angle={-32}
                textAnchor="end"
                height={78}
              />
              <YAxis
                domain={[0, yMax]}
                allowDecimals={false}
                tick={{ fill: "var(--scorers-chart-axis)", fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: "var(--scorers-chart-axis-line)" }}
                width={40}
                label={{
                  value: "Goals",
                  angle: -90,
                  position: "insideLeft",
                  offset: 4,
                  style: {
                    fill: "var(--scorers-chart-axis-muted)",
                    fontSize: 11,
                    fontWeight: 600,
                  },
                }}
              />
              <Tooltip
                content={<BarGoalsTooltip suffixText={barTooltipSuffix} />}
                cursor={{
                  fill: "var(--scorers-chart-bar-cursor)",
                  radius: 8,
                }}
              />
              <Bar
                dataKey="goals"
                name="Goals"
                radius={[10, 10, 4, 4]}
                maxBarSize={56}
                animationDuration={900}
                animationEasing="ease-out"
              >
                {barData.map((_, i) => (
                  <Cell
                    key={`c-${i}`}
                    fill={`url(#scorers-bar-grad-${i})`}
                    stroke={PLAYER_STROKES[i % PLAYER_STROKES.length]}
                    strokeWidth={1}
                    strokeOpacity={0.85}
                    style={{ filter: "url(#scorers-bar-glow)" }}
                  />
                ))}
                <LabelList
                  dataKey="goals"
                  position="top"
                  fill="var(--text-secondary)"
                  fontSize={11}
                  fontWeight={700}
                  offset={8}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <footer className="scorers-chart__footer">
          <span className="scorers-chart__foot-note">{barFooter}</span>
        </footer>
      </div>
    );
  }

  const {
    chartData,
    appearanceChartData,
    efficiencyScatterData,
    efficiencyPlayers,
    clubMatchesPlayed,
    topPlayers,
    highlightPlayer,
    highlightAddedExtra,
    seasonLabel,
    dataSeasons,
  } = built;
  // Games played come from the lineups on the match sheets. Only seasons whose sheets list every
  // player are trusted for that (2026 on); earlier sheets list only the scorers, so a count would
  // undercount (see rosterAbsenceSeasons in the config).
  const lineupsComplete = (chartCfg.rosterAbsenceSeasons ?? []).map(String).includes(String(scope));
  const isAppearanceView = lineView === LINE_VIEW_APPEARANCE;
  const isEfficiencyView = lineView === LINE_VIEW_EFFICIENCY;
  const legendPlayers = isEfficiencyView ? efficiencyPlayers : topPlayers;
  const activeViewDef =
    enabledChartViews.find((view) => view.id === lineView) ?? enabledChartViews[0];
  const activeChartData = isAppearanceView ? appearanceChartData : chartData;
  const xDataKey = isAppearanceView ? "appearanceLabel" : "weekLabel";
  const visiblePlayers = topPlayers.filter((p) => !hiddenPlayers.has(p));
  const visibleScatterData = efficiencyScatterData.filter(
    (row) => !hiddenPlayers.has(row.playerKey)
  );
  // The member's dot is drawn last so it sits on top of any dot it overlaps.
  const scatterRows = [...visibleScatterData].sort(
    (a, b) =>
      Number(isSamePlayer(a.playerKey, highlightPlayer)) -
      Number(isSamePlayer(b.playerKey, highlightPlayer))
  );
  const maxScatterGoals = Math.max(
    1,
    ...visibleScatterData.map((row) => row.goals || 0)
  );
  const scatterYUpper = Math.ceil(maxScatterGoals * 1.12);
  const scatterXUpper = Math.max(1, clubMatchesPlayed);
  const maxLineGoals = Math.max(
    1,
    ...visiblePlayers.map((p) => {
      const rows = activeChartData;
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        const value = rows[i]?.[p];
        if (typeof value === "number") return value;
      }
      return 0;
    })
  );
  const yUpper = Math.ceil(maxLineGoals * 1.08);

  return (
    <div className="scorers-chart">
      <DataSourceBadge source={scorersChartSource} context="Scorers Chart" />
      <header className="scorers-chart__header">
        <div className="scorers-chart__headline">
          <h2 className="scorers-chart__title">Race to the golden boot</h2>
          <p className="scorers-chart__subtitle">
            {dataSeasons.length > 1 ? "Seasons " : "Season "}
            {seasonLabel}
            {isEfficiencyView ? (
              <>
                {" "}
                · All tracked players with at least one appearance · Goals vs
                matches played
              </>
            ) : (
              <>
                {" "}
                · Top {topPlayers.length - (highlightAddedExtra ? 1 : 0)} by total goals
                {highlightPlayer ? " plus you" : ""} ·{" "}
                {isAppearanceView
                  ? "Cumulative goals by match appearance · Steeper line = more goals per game played"
                  : "Cumulative goals per week (Monday–Sunday)"}
              </>
            )}
          </p>
        </div>
        <div className="scorers-chart__badge" aria-hidden>
          <span className="scorers-chart__badge-glow" />
          <span className="scorers-chart__badge-inner">Live season arc</span>
        </div>
      </header>

      <div className="scorers-chart__season-bar scoring-trends-year-selector">
        <label htmlFor="scorers-chart-season-scope">View</label>
        <div className="select-wrapper">
          <Select
            id="scorers-chart-season-scope"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
          >
            {selectOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {enabledChartViews.length > 1 ? (
        <div
          className="scorers-chart__line-view-tabs stats-view-tabs"
          role="tablist"
          aria-label="Scorers chart layout"
        >
          {enabledChartViews.map((view) => (
            <button
              key={view.id}
              type="button"
              role="tab"
              id={view.tabId}
              data-tour={`scorers-view-${view.id}`}
              aria-selected={lineView === view.id}
              aria-controls="scorers-line-chart-panel"
              className={`stats-view-tab${lineView === view.id ? " active" : ""}`}
              onClick={() => setLineView(view.id)}
            >
              {view.label}
            </button>
          ))}
        </div>
      ) : null}

      <PlayerLegend
        topPlayers={legendPlayers}
        hiddenPlayers={hiddenPlayers}
        onToggle={togglePlayer}
        onShowAll={showAllPlayers}
        highlightPlayer={highlightPlayer}
      />

      <div
        className="scorers-chart__canvas-wrap"
        id="scorers-line-chart-panel"
        data-tour="scorers-chart-panel"
        role="tabpanel"
        aria-labelledby={activeViewDef?.tabId ?? "scorers-line-view-season"}
      >
        <div className="scorers-chart__grid-bg" aria-hidden />
        {isEfficiencyView ? (
          visibleScatterData.length === 0 ? (
            <div className="scorers-chart__chart-empty" role="status">
              <p>Every player is hidden. Turn at least one name on above.</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={460} debounce={50}>
              <ScatterChart margin={{ top: 16, right: 16, left: 4, bottom: 8 }}>
                <defs>
                  <filter
                    id="scorers-scatter-glow"
                    x="-40%"
                    y="-40%"
                    width="180%"
                    height="180%"
                  >
                    <feGaussianBlur stdDeviation="2" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                <CartesianGrid
                  stroke="var(--scorers-chart-grid)"
                  strokeDasharray="4 10"
                />
                <XAxis
                  type="number"
                  dataKey="matchesPlayed"
                  domain={[0, scatterXUpper]}
                  allowDecimals={false}
                  tick={{ fill: "var(--scorers-chart-axis)", fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: "var(--scorers-chart-axis-line)" }}
                  label={{
                    value: "Matches played",
                    position: "insideBottom",
                    offset: -2,
                    style: {
                      fill: "var(--scorers-chart-axis-muted)",
                      fontSize: 10,
                      fontWeight: 600,
                    },
                  }}
                />
                <YAxis
                  type="number"
                  dataKey="goals"
                  domain={[0, scatterYUpper]}
                  allowDecimals={false}
                  tick={{ fill: "var(--scorers-chart-axis)", fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: "var(--scorers-chart-axis-line)" }}
                  width={36}
                  label={{
                    value: "Goals scored",
                    angle: -90,
                    position: "insideLeft",
                    offset: 8,
                    style: {
                      fill: "var(--scorers-chart-axis-muted)",
                      fontSize: 11,
                      fontWeight: 600,
                    },
                  }}
                />
                <Tooltip
                  content={<EfficiencyScatterTooltip highlightPlayer={highlightPlayer} />}
                  cursor={{ strokeDasharray: "4 4" }}
                />
                <Scatter
                  data={scatterRows}
                  isAnimationActive
                  animationDuration={900}
                  animationEasing="ease-out"
                  shape={(props) => {
                    const { cx, cy, payload } = props;
                    if (cx == null || cy == null || !payload?.playerKey) return null;
                    const playerIndex = efficiencyPlayers.indexOf(payload.playerKey);
                    const color =
                      PLAYER_STROKES[
                        (playerIndex >= 0 ? playerIndex : 0) % PLAYER_STROKES.length
                      ];
                    if (isSamePlayer(payload.playerKey, highlightPlayer)) {
                      const xRatio = payload.matchesPlayed / scatterXUpper;
                      const anchor = xRatio > 0.75 ? "end" : xRatio < 0.15 ? "start" : "middle";
                      const labelX = anchor === "end" ? cx + 12 : anchor === "start" ? cx - 12 : cx;
                      const labelAbove = payload.goals <= scatterYUpper * 0.88;
                      return (
                        <g>
                          <circle
                            cx={cx}
                            cy={cy}
                            r={16}
                            fill="none"
                            stroke={HIGHLIGHT_STROKE}
                            strokeWidth={3.5}
                            style={{ filter: "url(#scorers-scatter-glow)" }}
                          />
                          <circle
                            cx={cx}
                            cy={cy}
                            r={9}
                            fill={color}
                            stroke="var(--bg-card)"
                            strokeWidth={2}
                          />
                          <text
                            x={labelX}
                            y={labelAbove ? cy - 24 : cy + 33}
                            textAnchor={anchor}
                            fill={HIGHLIGHT_STROKE}
                            stroke="var(--bg-card)"
                            strokeWidth={4}
                            paintOrder="stroke"
                            fontSize={12}
                            fontWeight={800}
                          >
                            {getDisplayName(payload.playerKey)} ·{" "}
                            {(payload.goalsPerMatch ?? 0).toFixed(2)} goals/match
                          </text>
                        </g>
                      );
                    }
                    return (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={9}
                        fill={color}
                        fillOpacity={highlightPlayer ? 0.7 : 1}
                        stroke="var(--bg-card)"
                        strokeWidth={2}
                        style={{ filter: "url(#scorers-scatter-glow)" }}
                      />
                    );
                  }}
                />
              </ScatterChart>
            </ResponsiveContainer>
          )
        ) : visiblePlayers.length === 0 ? (
          <div className="scorers-chart__chart-empty" role="status">
            <p>Every player is hidden. Turn at least one name on above.</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={460} debounce={50}>
            <LineChart
              data={activeChartData}
              margin={{ top: 16, right: 8, left: 0, bottom: 8 }}
            >
              <defs>
                <filter
                  id="scorers-chart-glow"
                  x="-40%"
                  y="-40%"
                  width="180%"
                  height="180%"
                >
                  <feGaussianBlur stdDeviation="2.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              <CartesianGrid
                stroke="var(--scorers-chart-grid)"
                strokeDasharray="4 10"
                vertical={false}
              />
              <XAxis
                dataKey={xDataKey}
                tick={{ fill: "var(--scorers-chart-axis)", fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: "var(--scorers-chart-axis-line)" }}
                interval="preserveStartEnd"
                minTickGap={isAppearanceView ? 22 : 28}
              />
              <YAxis
                domain={[0, yUpper]}
                allowDecimals={false}
                tick={{ fill: "var(--scorers-chart-axis)", fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: "var(--scorers-chart-axis-line)" }}
                width={36}
                label={{
                  value: "Cumulative goals",
                  angle: -90,
                  position: "insideLeft",
                  offset: 8,
                  style: {
                    fill: "var(--scorers-chart-axis-muted)",
                    fontSize: 11,
                    fontWeight: 600,
                  },
                }}
              />
              <Tooltip
                content={(props) => (
                  <LineChartTooltip
                    {...props}
                    hiddenPlayers={hiddenPlayers}
                    showActiveWeeks={trackActiveWeeks && !isAppearanceView}
                    appearanceMode={isAppearanceView}
                    highlightPlayer={highlightPlayer}
                    showMatchesPlayed={lineupsComplete}
                  />
                )}
                cursor={{
                  stroke: "var(--scorers-chart-cursor)",
                  strokeWidth: 1,
                  strokeDasharray: "4 4",
                }}
              />
              {[...topPlayers.keys()]
                .sort((a, b) =>
                  // The highlighted line is drawn last so it sits on top of the others.
                  Number(topPlayers[a] === highlightPlayer) - Number(topPlayers[b] === highlightPlayer)
                )
                .map((i) => {
                const player = topPlayers[i];
                if (hiddenPlayers.has(player)) return null;
                const isYou = player === highlightPlayer;
                return (
                  <Line
                    key={player}
                    type="monotone"
                    dataKey={player}
                    name={player}
                    stroke={isYou ? HIGHLIGHT_STROKE : PLAYER_STROKES[i % PLAYER_STROKES.length]}
                    strokeWidth={isYou ? 5 : 2.75}
                    strokeOpacity={highlightPlayer && !isYou ? 0.55 : 1}
                    dot={false}
                    activeDot={{
                      r: 6,
                      strokeWidth: 2,
                      stroke: "var(--bg-card)",
                      filter: "url(#scorers-chart-glow)",
                    }}
                    connectNulls={!isAppearanceView}
                    isAnimationActive
                    animationDuration={1200}
                    animationEasing="ease-out"
                  />
                );
              })}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      <footer className="scorers-chart__footer">
        <span className="scorers-chart__foot-note">
          {isEfficiencyView ? (
            <>
              Each dot is one tracked player who appeared in at least one league match
              ({efficiencyPlayers.length} players) · X-axis = matches played (0–
              {scatterXUpper} club games) · Y-axis = total goals · Goals per match in
              tooltip
            </>
          ) : isAppearanceView ? (
            <>
              X-axis counts only matches each player appeared in · Lines stop when a
              player has no further appearances · Steeper slope = more goals per
              match played
            </>
          ) : (
            <>
              Weeks with at least one played league match · Data source:{" "}
              {dataSeasons.map((y, i) => (
                <span key={y}>
                  {i > 0 ? ", " : null}
                  <code>{y}.json</code>
                </span>
              ))}
            </>
          )}
          {lineupsComplete ? null : (
            <>
              {" "}
              · Games played are not shown for {seasonLabel}: match sheets before 2026 list only
              the players who scored, so the counts would be too low
            </>
          )}
        </span>
      </footer>
    </div>
  );
}
