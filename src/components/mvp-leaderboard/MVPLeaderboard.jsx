import { useState, useMemo } from "react";
import { config } from "../../leaderboard-config.js";
import { fetchStatsLeaderboardSeason } from "../../services/supabase/data";
import { useRemoteSeasonResource } from "../../hooks/useRemoteSeasonResource.js";
import { DataSourceBadge } from "../data-source-badge/DataSourceBadge";
import { LoadingShell } from "../loading-shell/LoadingShell";
import { MemberName } from "../member-highlight";
import { useIsMember } from "../../context/member-context.js";
import { MVP_WEIGHTS } from "../../utils/position-weights.js";
import { buildMvpRanking } from "../../utils/mvp-ranking.js";
import "../fun-stats/FunStats.css"; // Reuse MVP styles from FunStats.css

// Import leaderboard data for MVP calculations
const leaderboardDataModules = import.meta.glob('../../data/leaderboard-data/20*.json', { eager: true });

// Build leaderboardDataByYear object from imported modules
const leaderboardDataByYear = {};
Object.entries(leaderboardDataModules).forEach(([path, module]) => {
  const yearMatch = path.match(/(\d{4})\.json$/);
  if (yearMatch) {
    leaderboardDataByYear[yearMatch[1]] = module.default;
  }
});

// Get available MVP seasons (from config or discovered files)
const getMVPSeasons = () => {
  if (config.MVP_LEADERBOARD?.seasons) {
    return config.MVP_LEADERBOARD.seasons;
  }
  // Fallback to discovered files
  return Object.keys(leaderboardDataByYear).sort((a, b) => b - a);
};

// Row/card wrapper: adds the member highlight when the row is about the logged-in member's player.
const MemberRow = ({ name, className, children, ...rest }) => {
  const isMe = useIsMember(name);
  return (
    <div className={isMe ? `${className} member-row-highlight` : className} {...rest}>
      {children}
    </div>
  );
};

const isMvpSeasonRemote = (season) =>
  Boolean(config.SUPABASE?.enabled && config.SUPABASE?.readModules?.statsLeaderboard) &&
  Number(season) >= 2026;

export const MVPLeaderboard = () => {
  const mvpSeasons = useMemo(() => getMVPSeasons(), []);
  const { dataBySeason: remoteLeaderboardBySeason, isLoading: isMvpDataLoading } = useRemoteSeasonResource({
    seasons: mvpSeasons,
    isSeasonRemote: isMvpSeasonRemote,
    fetcher: fetchStatsLeaderboardSeason,
  });
  
  // Season selector for MVP (uses config default)
  const [mvpSelectedSeason, setMvpSelectedSeason] = useState(
    config.MVP_LEADERBOARD?.defaultSeason || "all"
  );

  // ================== MVP INDEX (using leaderboard data with intelligent position weighting) ==================
  const mvpIndex = useMemo(() => {
    if (!config.MVP_LEADERBOARD?.enabled) return null;

    const seasonsToUse = mvpSelectedSeason === "all" ? mvpSeasons : [mvpSelectedSeason];
    const { ranked, totalPlayers } = buildMvpRanking({
      seasons: seasonsToUse,
      getSeasonRows: (year) => remoteLeaderboardBySeason[year] || leaderboardDataByYear[year],
    });

    return {
      players: ranked.slice(0, 20),
      totalPlayers,
      seasonLabel: mvpSelectedSeason === "all" ? "All Time" : mvpSelectedSeason,
      weights: MVP_WEIGHTS, // Pass weights for display
    };
  }, [mvpSelectedSeason, mvpSeasons, remoteLeaderboardBySeason]);

  if (!config.MVP_LEADERBOARD?.enabled) {
    return null;
  }

  if (isMvpDataLoading) {
    return (
      <div className="fun-stats">
        <LoadingShell label="Loading MVP leaderboard..." minHeight={360} />
      </div>
    );
  }

  if (!mvpIndex) {
    return (
      <div className="fun-stats">
        <div className="no-data-message">
          <p>Loading MVP data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="fun-stats">
      <DataSourceBadge
        source={
          mvpSelectedSeason === "all"
            ? (Object.keys(remoteLeaderboardBySeason).length > 0 ? "supabase" : "json-fallback")
            : (Array.isArray(remoteLeaderboardBySeason[mvpSelectedSeason]) ? "supabase" : "json-fallback")
        }
        context="MVP Leaderboard"
      />
      <div className="mvp-index-section">
        <div className="section-header">
          <div className="mvp-header-row">
            <div>
              <h2>🏆 MVP Leaderboard</h2>
              <p className="section-subtitle">
                {mvpIndex.seasonLabel} rankings for players with 10+ matches
              </p>
            </div>
            <div className="mvp-season-selector">
              <label htmlFor="mvp-season">Season</label>
              <div className="select-wrapper">
                <select
                  id="mvp-season"
                  value={mvpSelectedSeason}
                  onChange={(e) => setMvpSelectedSeason(e.target.value)}
                >
                  <option value="all">All Time</option>
                  {mvpSeasons.map(year => (
                    <option key={year} value={year}>{year}</option>
                  ))}
                </select>
                <span className="select-arrow">▼</span>
              </div>
            </div>
          </div>
        </div>

        <div className="mvp-formula-container">
          <h3 className="formula-title">📊 How is MVP Score calculated?</h3>
          <div className="mvp-formula-grid">
            <div className="formula-metric">
              <span className="metric-weight">{(MVP_WEIGHTS.WIN_RATE * 100).toFixed(0)}%</span>
              <span className="metric-name">Win Rate</span>
              <span className="metric-desc">% of matches won with your team</span>
            </div>
            <div className="formula-metric weighted">
              <span className="metric-weight">{(MVP_WEIGHTS.WEIGHTED_GOALS * 100).toFixed(0)}%</span>
              <span className="metric-name">Weighted Goals</span>
              <span className="metric-desc">Goals × Position Multiplier (GK: 4x, DEF: 2.5x, MID: 1.5x, FWD: 1x)</span>
            </div>
            <div className="formula-metric">
              <span className="metric-weight">{(MVP_WEIGHTS.ATTENDANCE * 100).toFixed(0)}%</span>
              <span className="metric-name">Attendance</span>
              <span className="metric-desc">% of max matches played</span>
            </div>
            <div className="formula-metric bonus">
              <span className="metric-weight">+{MVP_WEIGHTS.CLEAN_SHEET_BONUS}</span>
              <span className="metric-name">Clean Sheets</span>
              <span className="metric-desc">Bonus points per clean sheet</span>
            </div>
            <div className="formula-metric bonus">
              <span className="metric-weight">+{MVP_WEIGHTS.HAT_TRICK_BONUS}</span>
              <span className="metric-name">Hat Tricks</span>
              <span className="metric-desc">Bonus points per hat trick</span>
            </div>
          </div>
          <p className="formula-note">
            💡 Position-based weighting ensures fair comparison: A defender's goal counts more than a striker's goal.
            {mvpSelectedSeason === "all" && " For All Time: position multipliers are calculated per-season based on games played."}
          </p>
        </div>

        {mvpIndex.players.length >= 3 && (
          <div className="mvp-podium">
            {mvpIndex.players.slice(0, 3).map((p, idx) => (
              <MemberRow key={p.name} name={p.name} className={`podium-spot position-${idx + 1}`}>
                <div className="podium-medal">
                  {idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}
                </div>
                <div className="podium-name"><MemberName name={p.name}>{p.name}</MemberName></div>
                <div className="podium-position-badge" title={p.positionDetails || p.position}>
                  {p.position}
                  {p.isMultiPosition && <span className="multi-pos-indicator">⚡</span>}
                </div>
                <div className="podium-multiplier">
                  ×{p.effectiveMultiplier}
                  {p.isMultiPosition && <span className="calc-note">dynamic</span>}
                </div>
                <div className="podium-score">{p.mvpScore}</div>
                <div className="podium-breakdown">
                  <span>{p.winPct}% WR</span>
                  <span>{p.goals}G → {p.weightedGoals}WG</span>
                  <span>{p.matches}M</span>
                </div>
              </MemberRow>
            ))}
          </div>
        )}

        {mvpIndex.players.length > 3 && (
          <div className="mvp-table">
            <div className="mvp-header">
              <span className="col-rank">#</span>
              <span className="col-name">Player</span>
              <span className="col-pos">Pos</span>
              <span className="col-score">Score</span>
              <span className="col-matches">M</span>
              <span className="col-goals">G</span>
              <span className="col-wg">WG</span>
              <span className="col-mult">×</span>
              <span className="col-winrate">WR%</span>
            </div>
            {mvpIndex.players.slice(3).map((p, idx) => (
              <MemberRow key={p.name} name={p.name} className="mvp-row" title={p.positionDetails || ''}>
                <span className="col-rank">{idx + 4}</span>
                <span className="col-name">
                  <MemberName name={p.name}>{p.name}</MemberName>
                  {p.isMultiPosition && <span className="multi-pos-dot" title={p.positionDetails}>⚡</span>}
                </span>
                <span className="col-pos">{p.position}</span>
                <span className="col-score">{p.mvpScore}</span>
                <span className="col-matches">{p.matches}</span>
                <span className="col-goals">{p.goals}</span>
                <span className="col-wg">{p.weightedGoals}</span>
                <span className="col-mult">{p.effectiveMultiplier}</span>
                <span className="col-winrate">{p.winPct}%</span>
              </MemberRow>
            ))}
          </div>
        )}

        {mvpIndex.players.length === 0 && (
          <div className="no-data-message">
            <p>No players with 10+ matches found for this season.</p>
          </div>
        )}
      </div>
    </div>
  );
};

