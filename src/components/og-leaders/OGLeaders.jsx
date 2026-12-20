import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Text,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { config } from "../../leaderboard-config.js";
import { fetchSeasonMatches } from "../../services/supabase/data";
import { useRemoteSeasonResource } from "../../hooks/useRemoteSeasonResource.js";
import { DataSourceBadge } from "../data-source-badge/DataSourceBadge";
import { LoadingShell } from "../loading-shell/LoadingShell";
import { getDisplayName } from "../../utils/playerDisplayName.js";
import { useIsMember } from "../../context/member-context.js";
import { MemberName } from "../member-highlight";
import {
  buildCumulativeOgLeadersData,
  getOgLeaderSeasonKeys,
} from "../../utils/og-leaders-data.js";
import "../scorers-chart/ScorersChart.css";
import "./OGLeaders.css";

const PLAYER_STROKES = [
  "#fb7185",
  "#f472b6",
  "#c084fc",
  "#f97316",
  "#fbbf24",
  "#22d3ee",
  "#60a5fa",
  "#4ade80",
  "#2dd4bf",
  "#a3e635",
];

/** X-axis label that turns gold for the logged-in member's own bar. */
function OgAxisTick(props) {
  const { payload, fill, ...rest } = props;
  const isMe = useIsMember(payload?.value);
  return (
    <Text {...rest} payload={payload} fill={isMe ? "var(--gold)" : fill} fontWeight={isMe ? 700 : undefined}>
      {getDisplayName(payload?.value)}
    </Text>
  );
}

function OgNameButton({ name, ogs, isActive, onSelect }) {
  const isMe = useIsMember(name);
  return (
    <button
      type="button"
      className={`ogl-name-btn${isActive ? " is-active" : ""}${isMe ? " member-row-highlight" : ""}`}
      onClick={onSelect}
    >
      <span>
        <MemberName name={name} />
      </span>
      <span className="ogl-name-btn__count">{ogs}</span>
    </button>
  );
}

function OgBarTooltip({ active, payload, scopeLabel }) {
  if (!active || !payload?.length) return null;
  const row = payload[0];
  const name = row?.payload?.playerKey;
  if (name == null) return null;
  return (
    <div className="scorers-chart-tooltip scorers-chart-tooltip--bar">
      <div className="scorers-chart-tooltip__title">
        <MemberName name={name} />
      </div>
      <p className="scorers-chart-bar-tooltip__stat">
        <span className="scorers-chart-bar-tooltip__value">{row.value}</span>
        <span className="scorers-chart-bar-tooltip__suffix">
          {" "}
          own goal{row.value === 1 ? "" : "s"} · {scopeLabel}
        </span>
      </p>
      <p className="ogl-tooltip-hint">Click the bar or name below for match list</p>
    </div>
  );
}

const isOgSeasonRemote = (season) =>
  Boolean(config.SUPABASE?.enabled && config.SUPABASE?.readModules?.weeklyTracker) &&
  Number(season) >= 2026;

const fetchOgSeasonEnvelope = (season) =>
  fetchSeasonMatches(season).then((matches) => ({ season, matches }));

export function OGLeaders() {
  const chartCfg = config.OG_LEADERS || {};
  const topN = typeof chartCfg.topN === "number" ? chartCfg.topN : 15;
  const ogSeasons = useMemo(() => getOgLeaderSeasonKeys(), []);
  const defaultSeason = useMemo(() => {
    const configured = chartCfg.defaultSeason;
    if (configured === "all" || ogSeasons.includes(configured)) return configured;
    if (ogSeasons.includes("2026")) return "2026";
    return ogSeasons[ogSeasons.length - 1] || "all";
  }, [chartCfg.defaultSeason, ogSeasons]);
  const [selectedSeason, setSelectedSeason] = useState(defaultSeason);
  const { dataBySeason: remoteSeasonData, isLoading: isOgDataLoading } = useRemoteSeasonResource({
    seasons: ogSeasons,
    isSeasonRemote: isOgSeasonRemote,
    fetcher: fetchOgSeasonEnvelope,
  });

  const seasonsForBuild = useMemo(
    () => (selectedSeason === "all" ? ogSeasons : [selectedSeason]),
    [selectedSeason, ogSeasons]
  );

  const built = useMemo(
    () => buildCumulativeOgLeadersData({ topN, seasonDataByYear: remoteSeasonData, seasons: seasonsForBuild }),
    [topN, remoteSeasonData, seasonsForBuild]
  );

  const seasonSelectOptions = useMemo(
    () => [
      { value: "all", label: "All seasons (cumulative)" },
      ...ogSeasons.map((y) => ({ value: y, label: `${y} season` })),
    ],
    [ogSeasons]
  );

  const [selectedPlayer, setSelectedPlayer] = useState(null);

  const closeModal = useCallback(() => setSelectedPlayer(null), []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeModal]);

  const onBarClick = useCallback((entry) => {
    const key = entry?.payload?.playerKey ?? entry?.playerKey;
    if (key) setSelectedPlayer(key);
  }, []);

  const selectedRow = selectedPlayer ? built.byPlayer.get(selectedPlayer) : null;
  const isAllSeasons = selectedSeason === "all";

  const seasonSelector = (
    <div className="scorers-chart__season-bar scoring-trends-year-selector">
      <label htmlFor="og-leaders-season-select">Season</label>
      <div className="select-wrapper">
        <select
          id="og-leaders-season-select"
          value={selectedSeason}
          onChange={(e) => setSelectedSeason(e.target.value)}
        >
          {seasonSelectOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <span className="select-arrow">▼</span>
      </div>
    </div>
  );

  if (isOgDataLoading) {
    return (
      <div className="scorers-chart og-leaders">
        <LoadingShell label="Loading OG leaders..." minHeight={360} />
      </div>
    );
  }

  if (!built.barData.length) {
    return (
      <div className="scorers-chart og-leaders scorers-chart--empty">
        {seasonSelector}
        <p>
          No own goals found {isAllSeasons ? "in attendance data" : `for ${selectedSeason}`}.
        </p>
        <p className="ogl-empty-note">
          Counts every played, non-cancelled, non-tournament match in{" "}
          <code>attendance-data/20*.json</code> where a player row has{" "}
          <code>ownGoals</code> &gt; 0.
        </p>
      </div>
    );
  }

  const yMax = Math.max(1, Math.ceil(built.maxOgs * 1.12));
  const seasonLabel = built.seasonKeys.join(", ");

  return (
    <div className="scorers-chart og-leaders">
      <DataSourceBadge
        source={Object.keys(remoteSeasonData).length > 0 ? "supabase" : "json-fallback"}
        context="OG Leaders"
      />
      <header className="scorers-chart__header">
        <div className="scorers-chart__headline">
          <h2 className="scorers-chart__title scorers-chart__title--bar ogl-title">
            OG leaders
          </h2>
          <p className="scorers-chart__subtitle">
            {isAllSeasons
              ? "Cumulative own goals across every season in attendance data"
              : `Own goals for the ${selectedSeason} season`}{" "}
            · Top {built.topPlayers.length} in this view (low → high left to right)
          </p>
        </div>
        <div className="scorers-chart__badge" aria-hidden>
          <span className="scorers-chart__badge-glow" />
          <span className="scorers-chart__badge-inner">
            {isAllSeasons ? "All seasons" : selectedSeason}
          </span>
        </div>
      </header>

      {seasonSelector}

      <p className="ogl-meta">
        <strong>{built.matchCount}</strong> matches scanned · Seasons{" "}
        <strong>{seasonLabel}</strong>
      </p>

      <div className="scorers-chart__canvas-wrap scorers-chart__canvas-wrap--bar">
        <div className="scorers-chart__grid-bg" aria-hidden />
        <ResponsiveContainer width="100%" height={480} debounce={50}>
          <BarChart
            data={built.barData}
            margin={{ top: 28, right: 12, left: 4, bottom: 88 }}
          >
            <defs>
              <filter
                id="ogl-bar-glow"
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
              {built.barData.map((_, i) => (
                <linearGradient
                  key={`ogl-g-${i}`}
                  id={`ogl-bar-grad-${i}`}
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
              tick={<OgAxisTick fill="var(--scorers-chart-axis)" fontSize={10} />}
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
              width={44}
              label={{
                value: "Own goals",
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
              content={<OgBarTooltip scopeLabel={isAllSeasons ? "cumulative, all seasons" : `${selectedSeason} season`} />}
              cursor={{
                fill: "var(--scorers-chart-bar-cursor)",
                radius: 8,
              }}
            />
            <Bar
              dataKey="ogs"
              name="Own goals"
              radius={[10, 10, 4, 4]}
              maxBarSize={56}
              animationDuration={900}
              animationEasing="ease-out"
              className="ogl-bar-hit"
              onClick={onBarClick}
            >
              {built.barData.map((_, i) => (
                <Cell
                  key={`ogl-c-${i}`}
                  fill={`url(#ogl-bar-grad-${i})`}
                  stroke={PLAYER_STROKES[i % PLAYER_STROKES.length]}
                  strokeWidth={1}
                  strokeOpacity={0.85}
                  style={{ filter: "url(#ogl-bar-glow)", cursor: "pointer" }}
                />
              ))}
              <LabelList
                dataKey="ogs"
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

      <div className="ogl-name-panel">
        <p className="ogl-name-panel__label">Open breakdown by player</p>
        <ul className="ogl-name-panel__list" role="list">
          {[...built.topPlayers].reverse().map((name) => {
            const ogs = built.byPlayer.get(name)?.totalOgs ?? 0;
            return (
              <li key={name}>
                <OgNameButton
                  name={name}
                  ogs={ogs}
                  isActive={selectedPlayer === name}
                  onSelect={() => setSelectedPlayer(name)}
                />
              </li>
            );
          })}
        </ul>
      </div>

      <footer className="scorers-chart__footer">
        <span className="scorers-chart__foot-note">
          Totals sum <code>ownGoals</code> on each player row in{" "}
          <code>src/data/attendance-data/20*.json</code>. New season files are picked up
          automatically. Click a player to see every match that contributed to their
          count.
        </span>
      </footer>

      {selectedPlayer && selectedRow && (
        <div
          className="ogl-modal-overlay"
          role="presentation"
          onClick={(e) => e.target === e.currentTarget && closeModal()}
        >
          <div
            className="ogl-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ogl-modal-title"
          >
            <div className="ogl-modal-head">
              <div>
                <h2 id="ogl-modal-title" className="ogl-modal-title">
                  <MemberName name={selectedPlayer} />
                </h2>
                <p className="ogl-modal-sub">
                  {selectedRow.totalOgs} own goal{selectedRow.totalOgs === 1 ? "" : "s"}{" "}
                  · {selectedRow.games.length} match
                  {selectedRow.games.length === 1 ? "" : "es"}
                </p>
              </div>
              <button
                type="button"
                className="ogl-modal-close"
                onClick={closeModal}
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <ul className="ogl-modal-list">
              {selectedRow.games.map((g, i) => (
                <li key={`${g.matchId}-${g.season}-${i}`} className="ogl-modal-row">
                  <div className="ogl-modal-row-top">
                    <span className="ogl-modal-ogs">
                      {g.ownGoals} OG{g.ownGoals === 1 ? "" : "s"}
                    </span>
                    <span className="ogl-modal-season">{g.season}</span>
                  </div>
                  <div className="ogl-modal-meta">
                    <span className="ogl-modal-date">{g.date}</span>
                    <span className="ogl-modal-day">{g.day}</span>
                    <span
                      className={`ogl-modal-team ogl-team-${String(g.teamColor).toLowerCase()}`}
                    >
                      {g.teamColor}
                    </span>
                  </div>
                  <div className="ogl-modal-score">{g.scorelineLabel}</div>
                  <div className="ogl-modal-id">Match id: {g.matchId}</div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
