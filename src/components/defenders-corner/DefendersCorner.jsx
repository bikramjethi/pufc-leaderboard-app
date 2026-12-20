import { useState, useMemo } from "react";
import { config } from "../../leaderboard-config.js";
import { getPlayerImage } from "../../utils/playerImages.js";
import { fetchSeasonMatches } from "../../services/supabase/data";
import { useRemoteSeasonResource } from "../../hooks/useRemoteSeasonResource.js";
import { DataSourceBadge } from "../data-source-badge/DataSourceBadge";
import { LoadingShell } from "../loading-shell/LoadingShell";
import { MemberName } from "../member-highlight";
import { useIsMember } from "../../context/member-context.js";
import "./DefendersCorner.css";

// Dynamically import all available match data files
const matchDataModules = import.meta.glob('../../data/attendance-data/20*.json', { eager: true });

// Build data objects
const matchDataByYear = {};
Object.entries(matchDataModules).forEach(([path, module]) => {
  const yearMatch = path.match(/(\d{4})\.json$/);
  if (yearMatch) {
    matchDataByYear[yearMatch[1]] = module.default;
  }
});

// Get configured seasons - all from tracker data now
const getTrackerSeasons = () => config.DEFENDERS_CORNER?.trackerSeasons || ["2024", "2025", "2026"];
const getDefenderPositions = () => config.DEFENDERS_CORNER?.defenderPositions || ["GK", "CB", "LB", "RB"];

// Helper to check if a position string indicates a defender (exact match for LB, RB, CB, GK only)
const isDefenderPosition = (positionStr) => {
  if (!positionStr) return false;
  const defPositions = getDefenderPositions();
  // Only exact match for the 4 defensive positions
  return defPositions.includes(positionStr.toUpperCase().trim());
};

// Helper to get valid matches (with backfill check for pre-2026 seasons)
const getValidMatches = (year) => {
  const data = matchDataByYear[year];
  if (!data?.matches) return [];
  return data.matches.filter(m => {
    if (!m.matchPlayed || m.matchCancelled) return false;
    // Skip tournament matches (round-robin days with no individual stats)
    if (m.isTournament) return false;
    // For 2024 and 2025, only include backfilled matches
    if (parseInt(year) < 2026 && !m.isBackfilled) return false;
    return true;
  });
};

// Helper to get winning team
const getWinningTeam = (scoreline) => {
  if (!scoreline || typeof scoreline !== 'object') return null;
  const teams = Object.keys(scoreline);
  if (teams.length !== 2) return null;
  const [team1, team2] = teams;
  const score1 = scoreline[team1] || 0;
  const score2 = scoreline[team2] || 0;
  if (score1 > score2) return team1;
  if (score2 > score1) return team2;
  return 'DRAW';
};

// Get players from attendance
const getPlayersFromAttendance = (attendance) => {
  if (!attendance || typeof attendance !== 'object') return [];
  const players = [];
  Object.entries(attendance).forEach(([team, teamPlayers]) => {
    if (Array.isArray(teamPlayers)) {
      teamPlayers.forEach(player => {
        if (player && player.name) {
          players.push({ ...player, team });
        }
      });
    }
  });
  return players;
};

// Helper to check if trackable
const isTrackablePlayer = (name) => {
  if (!name) return false;
  if (name === 'Others') return false;
  if (/\+\d+$/.test(name)) return false;
  return true;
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

const isSeasonRemote = (season) => Boolean(config.SUPABASE?.enabled) && Number(season) >= 2026;

export const DefendersCorner = () => {
  const trackerSeasons = useMemo(() => getTrackerSeasons(), []);
  const minMatches = config.DEFENDERS_CORNER?.minMatches || 5;
  
  const [selectedSeason, setSelectedSeason] = useState(config.DEFENDERS_CORNER?.defaultSeason || "all");
  const [activeTab, setActiveTab] = useState("least-conceded");
  const { dataBySeason: remoteMatchesBySeason, isLoading: isMatchesLoading } = useRemoteSeasonResource({
    seasons: trackerSeasons,
    isSeasonRemote,
    fetcher: fetchSeasonMatches,
  });

  // ==================== ALL STATS FROM TRACKER DATA ====================
  // Now using per-match positions from attendance data for all calculations
  const allTrackerMatches = useMemo(() => {
    const seasonsToUse = selectedSeason === "all" 
      ? trackerSeasons 
      : trackerSeasons.includes(selectedSeason) ? [selectedSeason] : [];
    return seasonsToUse.flatMap((year) => {
      const remote = remoteMatchesBySeason[year];
      if (Array.isArray(remote)) {
        return remote.filter((m) => {
          if (!m.matchPlayed || m.matchCancelled) return false;
          if (m.isTournament) return false;
          if (parseInt(year) < 2026 && !m.isBackfilled) return false;
          return true;
        });
      }
      return getValidMatches(year);
    });
  }, [selectedSeason, trackerSeasons, remoteMatchesBySeason]);

  // Defender stats from tracker data - used for ALL tabs now
  // Only counts a player as defender when they played LB, RB, CB, or GK in that specific match
  const defenderTrackerStats = useMemo(() => {
    const playerStats = {};

    allTrackerMatches.forEach(match => {
      const players = getPlayersFromAttendance(match.attendance);
      const winningTeam = getWinningTeam(match.scoreline);
      const isDraw = winningTeam === 'DRAW';
      
      players.forEach(player => {
        if (!isTrackablePlayer(player.name)) return;
        // Only consider this player if they played a defensive position in THIS match
        if (!isDefenderPosition(player.position)) return;

        const team = player.team;
        const oppTeam = Object.keys(match.scoreline).find(t => t !== team);
        const goalsConceded = oppTeam ? (match.scoreline[oppTeam] || 0) : 0;
        const isWin = winningTeam === team;
        const isLoss = !isDraw && !isWin;

        if (!playerStats[player.name]) {
          playerStats[player.name] = {
            name: player.name,
            matches: 0,
            wins: 0,
            draws: 0,
            losses: 0,
            goals: 0,
            ownGoals: 0,
            goalsConceded: 0,
            positions: {},
          };
        }

        playerStats[player.name].matches += 1;
        playerStats[player.name].goals += player.goals || 0;
        playerStats[player.name].ownGoals += player.ownGoals || 0;
        playerStats[player.name].goalsConceded += goalsConceded;
        if (isWin) playerStats[player.name].wins += 1;
        if (isDraw) playerStats[player.name].draws += 1;
        if (isLoss) playerStats[player.name].losses += 1;
        
        // Track positions played
        const pos = player.position?.toUpperCase() || 'DEF';
        playerStats[player.name].positions[pos] = (playerStats[player.name].positions[pos] || 0) + 1;
      });
    });

    return Object.values(playerStats)
      .filter(p => p.matches >= minMatches)
      .map(p => {
        // Get most played position
        const posEntries = Object.entries(p.positions);
        const mainPos = posEntries.length > 0 
          ? posEntries.sort((a, b) => b[1] - a[1])[0][0]
          : 'DEF';
        
        return {
          ...p,
          position: mainPos,
          avgConceded: p.matches > 0 ? (p.goalsConceded / p.matches).toFixed(2) : 0,
          winPct: p.matches > 0 ? ((p.wins / p.matches) * 100).toFixed(1) : 0,
          goalsPerMatch: p.matches > 0 ? (p.goals / p.matches).toFixed(2) : 0,
        };
      });
  }, [allTrackerMatches, minMatches]);

  // ==================== DEFENSIVE DUOS FROM TRACKER DATA ====================
  const defensiveDuos = useMemo(() => {
    const duoStats = {};

    allTrackerMatches.forEach(match => {
      const players = getPlayersFromAttendance(match.attendance);
      const winningTeam = getWinningTeam(match.scoreline);
      
      // Group by team
      const teams = {};
      players.forEach(p => {
        if (!isTrackablePlayer(p.name)) return;
        if (!teams[p.team]) teams[p.team] = [];
        teams[p.team].push(p);
      });

      // For each team, find defender pairs
      Object.entries(teams).forEach(([team, teamPlayers]) => {
        const defenders = teamPlayers.filter(p => 
          isDefenderPosition(p.position) || p.position?.toUpperCase().includes('B')
        );

        if (defenders.length < 2) return;

        const oppTeam = Object.keys(match.scoreline).find(t => t !== team);
        const goalsConceded = oppTeam ? (match.scoreline[oppTeam] || 0) : 0;
        const isWin = winningTeam === team;

        // Create pairs
        for (let i = 0; i < defenders.length; i++) {
          for (let j = i + 1; j < defenders.length; j++) {
            const key = [defenders[i].name, defenders[j].name].sort().join('|');
            
            if (!duoStats[key]) {
              duoStats[key] = {
                player1: [defenders[i].name, defenders[j].name].sort()[0],
                player2: [defenders[i].name, defenders[j].name].sort()[1],
                matches: 0,
                wins: 0,
                goalsConceded: 0,
                goalsScored: 0,
              };
            }
            
            duoStats[key].matches += 1;
            duoStats[key].goalsConceded += goalsConceded;
            duoStats[key].goalsScored += (defenders[i].goals || 0) + (defenders[j].goals || 0);
            if (isWin) duoStats[key].wins += 1;
          }
        }
      });
    });

    return Object.values(duoStats)
      .filter(d => d.matches >= 3)
      .map(d => ({
        ...d,
        winRate: ((d.wins / d.matches) * 100).toFixed(1),
        avgConceded: (d.goalsConceded / d.matches).toFixed(2),
        goalsPerMatch: (d.goalsScored / d.matches).toFixed(2),
      }));
  }, [allTrackerMatches]);

  // ==================== SORTED STATS (ALL FROM TRACKER DATA) ====================
  
  // Least goals conceded on avg
  const leastConceded = useMemo(() => {
    return [...defenderTrackerStats]
      .sort((a, b) => parseFloat(a.avgConceded) - parseFloat(b.avgConceded) || b.matches - a.matches)
      .slice(0, 15);
  }, [defenderTrackerStats]);

  // Most scoring defenders (from tracker - only when playing defensive positions)
  const topScoringDefenders = useMemo(() => {
    return [...defenderTrackerStats]
      .filter(p => p.goals > 0)
      .sort((a, b) => b.goals - a.goals || parseFloat(b.goalsPerMatch) - parseFloat(a.goalsPerMatch))
      .slice(0, 15);
  }, [defenderTrackerStats]);

  // Highest win % defenders (from tracker - only when playing defensive positions)
  const highestWinPct = useMemo(() => {
    return [...defenderTrackerStats]
      .sort((a, b) => parseFloat(b.winPct) - parseFloat(a.winPct) || b.wins - a.wins)
      .slice(0, 15);
  }, [defenderTrackerStats]);

  // Most wins defenders (from tracker - only when playing defensive positions)
  const mostWins = useMemo(() => {
    return [...defenderTrackerStats]
      .sort((a, b) => b.wins - a.wins || parseFloat(b.winPct) - parseFloat(a.winPct))
      .slice(0, 15);
  }, [defenderTrackerStats]);

  // Duo stats sorted (TRACKER DATA)
  const duosByLeastConceded = useMemo(() => {
    return [...defensiveDuos]
      .sort((a, b) => parseFloat(a.avgConceded) - parseFloat(b.avgConceded) || b.matches - a.matches)
      .slice(0, 10);
  }, [defensiveDuos]);

  const duosByScoring = useMemo(() => {
    return [...defensiveDuos]
      .filter(d => d.goalsScored > 0)
      .sort((a, b) => b.goalsScored - a.goalsScored)
      .slice(0, 10);
  }, [defensiveDuos]);

  const duosByWinPct = useMemo(() => {
    return [...defensiveDuos]
      .sort((a, b) => parseFloat(b.winRate) - parseFloat(a.winRate) || b.wins - a.wins)
      .slice(0, 10);
  }, [defensiveDuos]);

  const duosByWins = useMemo(() => {
    return [...defensiveDuos]
      .sort((a, b) => b.wins - a.wins)
      .slice(0, 10);
  }, [defensiveDuos]);

  // Tabs configuration - all now use tracker data
  const tabs = [
    { id: "least-conceded", label: "🧱 Least Conceded", icon: "🧱" },
    { id: "top-scorers", label: "⚽ Top Scorers", icon: "⚽" },
    { id: "win-rate", label: "📈 Win Rate", icon: "📈" },
    { id: "most-wins", label: "🏆 Most Wins", icon: "🏆" },
    { id: "duos", label: "🤝 Duos", icon: "🤝" },
  ];

  if (!config.DEFENDERS_CORNER?.enabled) return null;

  const seasonLabel = selectedSeason === "all" ? "All Time" : selectedSeason;
  const trackerMatchCount = allTrackerMatches.length;
  const defenderCount = defenderTrackerStats.length;

  // Data source label - all from tracker now
  const dataSourceLabel = `${trackerMatchCount} matches • ${defenderCount} defenders`;
  const hasRemoteForDefenderSeason =
    selectedSeason === "all"
      ? trackerSeasons.some((y) => Array.isArray(remoteMatchesBySeason[y]))
      : Array.isArray(remoteMatchesBySeason[selectedSeason]);
  const defendersSource = hasRemoteForDefenderSeason ? "supabase" : "json-fallback";

  if (isMatchesLoading) {
    return (
      <div className="defenders-corner">
        <LoadingShell label="Loading defenders corner..." minHeight={360} />
      </div>
    );
  }

  return (
    <div className="defenders-corner">
      <DataSourceBadge source={defendersSource} context="Defenders Corner" />
      <div className="dc-header">
        <div className="dc-title">
          <h2>🛡️ Defenders Corner</h2>
          <p className="dc-subtitle">
            Where the real heroes are celebrated • {seasonLabel}
          </p>
        </div>
        <div className="dc-season-selector">
          <span className="season-label">Season:</span>
          <select 
            value={selectedSeason} 
            onChange={(e) => setSelectedSeason(e.target.value)}
            className="season-select"
          >
            <option value="all">All Time</option>
            {trackerSeasons.map(year => (
              <option key={year} value={year}>{year}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="dc-nav">
        {tabs.map(tab => (
          <button
            key={tab.id}
            className={`dc-tab ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            <span className="tab-icon">{tab.icon}</span>
            <span className="tab-label">{tab.label.split(' ').slice(1).join(' ')}</span>
          </button>
        ))}
      </div>

      <div className="dc-data-source">
        <span className="source-badge">{dataSourceLabel}</span>
      </div>

      <div className="dc-content">
        {/* LEAST GOALS CONCEDED (TRACKER DATA) */}
        {activeTab === "least-conceded" && (
          <div className="dc-section">
            <div className="section-intro">
              <h3>🧱 Least Goals Conceded (Avg)</h3>
              <p>Defenders who let in the fewest goals per match</p>
            </div>
            
            {leastConceded.length >= 3 ? (
              <>
                <div className="dc-podium">
                  {leastConceded.slice(0, 3).map((p, idx) => (
                    <MemberRow key={p.name} name={p.name} className={`podium-card position-${idx + 1}`}>
                      <div className="podium-bg">
                        <img src={getPlayerImage(p.name)} alt={p.name} />
                      </div>
                      <div className="podium-overlay"></div>
                      <div className="podium-medal">{idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}</div>
                      <div className="podium-content">
                      <div className="podium-name"><MemberName name={p.name}>{p.name}</MemberName></div>
                      <div className="podium-position">{p.position}</div>
                      <div className="podium-stat-main">
                        <span className="stat-value">{p.avgConceded}</span>
                        <span className="stat-label">Goals/Match</span>
                      </div>
                      <div className="podium-stat-sub">{p.goalsConceded} total conceded</div>
                      <div className="podium-matches">{p.matches} matches</div>
                      </div>
                    </MemberRow>
                  ))}
                </div>

                {leastConceded.length > 3 && (
                  <div className="dc-table">
                    <div className="dc-table-header">
                      <span className="col-rank">#</span>
                      <span className="col-player">Player</span>
                      <span className="col-pos">Pos</span>
                      <span className="col-stat">Avg</span>
                      <span className="col-total">Total</span>
                      <span className="col-matches">M</span>
                    </div>
                    {leastConceded.slice(3).map((p, idx) => (
                      <MemberRow key={p.name} name={p.name} className="dc-table-row">
                        <span className="col-rank">{idx + 4}</span>
                        <span className="col-player"><MemberName name={p.name}>{p.name}</MemberName></span>
                        <span className="col-pos">{p.position}</span>
                        <span className="col-stat">{p.avgConceded}</span>
                        <span className="col-total">{p.goalsConceded}</span>
                        <span className="col-matches">{p.matches}</span>
                      </MemberRow>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="no-data">
                <p>Not enough tracker data for this season (min {minMatches} matches)</p>
              </div>
            )}
          </div>
        )}

        {/* TOP SCORING DEFENDERS (LEADERBOARD DATA) */}
        {activeTab === "top-scorers" && (
          <div className="dc-section">
            <div className="section-intro">
              <h3>⚽ Top Scoring Defenders</h3>
              <p>The unlikely goal-scorers from the back line</p>
            </div>
            
            {topScoringDefenders.length >= 3 ? (
              <>
                <div className="dc-podium">
                  {topScoringDefenders.slice(0, 3).map((p, idx) => (
                    <MemberRow key={p.name} name={p.name} className={`podium-card position-${idx + 1}`}>
                      <div className="podium-bg">
                        <img src={getPlayerImage(p.name)} alt={p.name} />
                      </div>
                      <div className="podium-overlay"></div>
                      <div className="podium-medal">{idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}</div>
                      <div className="podium-content">
                      <div className="podium-name"><MemberName name={p.name}>{p.name}</MemberName></div>
                      <div className="podium-position">{p.position}</div>
                      <div className="podium-stat-main">
                        <span className="stat-value">{p.goals}</span>
                        <span className="stat-label">Goals</span>
                      </div>
                      <div className="podium-stat-sub">{p.goalsPerMatch} per match</div>
                      <div className="podium-matches">{p.matches} matches</div>
                      </div>
                    </MemberRow>
                  ))}
                </div>

                {topScoringDefenders.length > 3 && (
                  <div className="dc-table">
                    <div className="dc-table-header">
                      <span className="col-rank">#</span>
                      <span className="col-player">Player</span>
                      <span className="col-pos">Pos</span>
                      <span className="col-stat">Goals</span>
                      <span className="col-total">GPM</span>
                      <span className="col-matches">M</span>
                    </div>
                    {topScoringDefenders.slice(3).map((p, idx) => (
                      <MemberRow key={p.name} name={p.name} className="dc-table-row">
                        <span className="col-rank">{idx + 4}</span>
                        <span className="col-player"><MemberName name={p.name}>{p.name}</MemberName></span>
                        <span className="col-pos">{p.position}</span>
                        <span className="col-stat">{p.goals}</span>
                        <span className="col-total">{p.goalsPerMatch}</span>
                        <span className="col-matches">{p.matches}</span>
                      </MemberRow>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="no-data">
                <p>No goals from defenders in this period</p>
              </div>
            )}
          </div>
        )}

        {/* WIN RATE (LEADERBOARD DATA) */}
        {activeTab === "win-rate" && (
          <div className="dc-section">
            <div className="section-intro">
              <h3>📈 Highest Win Rate</h3>
              <p>Defenders whose teams win the most</p>
            </div>
            
            {highestWinPct.length >= 3 ? (
              <>
                <div className="dc-podium">
                  {highestWinPct.slice(0, 3).map((p, idx) => (
                    <MemberRow key={p.name} name={p.name} className={`podium-card position-${idx + 1}`}>
                      <div className="podium-bg">
                        <img src={getPlayerImage(p.name)} alt={p.name} />
                      </div>
                      <div className="podium-overlay"></div>
                      <div className="podium-medal">{idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}</div>
                      <div className="podium-content">
                      <div className="podium-name"><MemberName name={p.name}>{p.name}</MemberName></div>
                      <div className="podium-position">{p.position}</div>
                      <div className="podium-stat-main">
                        <span className="stat-value">{p.winPct}%</span>
                        <span className="stat-label">Win Rate</span>
                      </div>
                      <div className="podium-stat-sub">{p.wins}W-{p.draws}D-{p.losses}L</div>
                      <div className="podium-matches">{p.matches} matches</div>
                      </div>
                    </MemberRow>
                  ))}
                </div>

                {highestWinPct.length > 3 && (
                  <div className="dc-table">
                    <div className="dc-table-header">
                      <span className="col-rank">#</span>
                      <span className="col-player">Player</span>
                      <span className="col-pos">Pos</span>
                      <span className="col-stat">Win%</span>
                      <span className="col-total">Wins</span>
                      <span className="col-matches">M</span>
                    </div>
                    {highestWinPct.slice(3).map((p, idx) => (
                      <MemberRow key={p.name} name={p.name} className="dc-table-row">
                        <span className="col-rank">{idx + 4}</span>
                        <span className="col-player"><MemberName name={p.name}>{p.name}</MemberName></span>
                        <span className="col-pos">{p.position}</span>
                        <span className="col-stat">{p.winPct}%</span>
                        <span className="col-total">{p.wins}</span>
                        <span className="col-matches">{p.matches}</span>
                      </MemberRow>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="no-data">
                <p>Not enough data for this season (min {minMatches} matches)</p>
              </div>
            )}
          </div>
        )}

        {/* MOST WINS (LEADERBOARD DATA) */}
        {activeTab === "most-wins" && (
          <div className="dc-section">
            <div className="section-intro">
              <h3>🏆 Most Wins</h3>
              <p>Defenders with the most victories</p>
            </div>
            
            {mostWins.length >= 3 ? (
              <>
                <div className="dc-podium">
                  {mostWins.slice(0, 3).map((p, idx) => (
                    <MemberRow key={p.name} name={p.name} className={`podium-card position-${idx + 1}`}>
                      <div className="podium-bg">
                        <img src={getPlayerImage(p.name)} alt={p.name} />
                      </div>
                      <div className="podium-overlay"></div>
                      <div className="podium-medal">{idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}</div>
                      <div className="podium-content">
                      <div className="podium-name"><MemberName name={p.name}>{p.name}</MemberName></div>
                      <div className="podium-position">{p.position}</div>
                      <div className="podium-stat-main">
                        <span className="stat-value">{p.wins}</span>
                        <span className="stat-label">Wins</span>
                      </div>
                      <div className="podium-stat-sub">{p.winPct}% win rate</div>
                      <div className="podium-matches">{p.matches} matches</div>
                      </div>
                    </MemberRow>
                  ))}
                </div>

                {mostWins.length > 3 && (
                  <div className="dc-table">
                    <div className="dc-table-header">
                      <span className="col-rank">#</span>
                      <span className="col-player">Player</span>
                      <span className="col-pos">Pos</span>
                      <span className="col-stat">Wins</span>
                      <span className="col-total">Win%</span>
                      <span className="col-matches">M</span>
                    </div>
                    {mostWins.slice(3).map((p, idx) => (
                      <MemberRow key={p.name} name={p.name} className="dc-table-row">
                        <span className="col-rank">{idx + 4}</span>
                        <span className="col-player"><MemberName name={p.name}>{p.name}</MemberName></span>
                        <span className="col-pos">{p.position}</span>
                        <span className="col-stat">{p.wins}</span>
                        <span className="col-total">{p.winPct}%</span>
                        <span className="col-matches">{p.matches}</span>
                      </MemberRow>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="no-data">
                <p>Not enough data for this season (min {minMatches} matches)</p>
              </div>
            )}
          </div>
        )}

        {/* DEFENSIVE DUOS (TRACKER DATA) */}
        {activeTab === "duos" && (
          <div className="dc-section">
            <div className="section-intro">
              <h3>🤝 Defensive Duos</h3>
              <p>Best defensive partnerships (min 3 matches together)</p>
            </div>
            
            {defensiveDuos.length > 0 ? (
              <div className="duo-categories">
                {/* Least Conceded Duos */}
                <div className="duo-category">
                  <h4>🧱 Tightest Defense (Least Conceded)</h4>
                  <div className="duo-grid">
                    {duosByLeastConceded.slice(0, 5).map((duo, idx) => (
                      <div key={`${duo.player1}-${duo.player2}`} className={`duo-card ${idx === 0 ? 'top-duo' : ''}`}>
                        <div className="duo-rank">#{idx + 1}</div>
                        <div className="duo-images">
                          <img src={getPlayerImage(duo.player1)} alt={duo.player1} />
                          <img src={getPlayerImage(duo.player2)} alt={duo.player2} />
                        </div>
                        <div className="duo-names">
                          <span><MemberName name={duo.player1}>{duo.player1}</MemberName></span>
                          <span className="amp">&</span>
                          <span><MemberName name={duo.player2}>{duo.player2}</MemberName></span>
                        </div>
                        <div className="duo-main-stat">
                          <span className="stat-value">{duo.avgConceded}</span>
                          <span className="stat-label">Goals/Match</span>
                        </div>
                        <div className="duo-matches">{duo.matches} matches</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Top Scoring Duos */}
                {duosByScoring.length > 0 && (
                  <div className="duo-category">
                    <h4>⚽ Top Scoring Duos</h4>
                    <div className="duo-grid">
                      {duosByScoring.slice(0, 5).map((duo, idx) => (
                        <div key={`${duo.player1}-${duo.player2}`} className={`duo-card ${idx === 0 ? 'top-duo' : ''}`}>
                          <div className="duo-rank">#{idx + 1}</div>
                          <div className="duo-images">
                            <img src={getPlayerImage(duo.player1)} alt={duo.player1} />
                            <img src={getPlayerImage(duo.player2)} alt={duo.player2} />
                          </div>
                          <div className="duo-names">
                            <span><MemberName name={duo.player1}>{duo.player1}</MemberName></span>
                            <span className="amp">&</span>
                            <span><MemberName name={duo.player2}>{duo.player2}</MemberName></span>
                          </div>
                          <div className="duo-main-stat">
                            <span className="stat-value">{duo.goalsScored}</span>
                            <span className="stat-label">Goals</span>
                          </div>
                          <div className="duo-matches">{duo.matches} matches</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Highest Win Rate Duos */}
                <div className="duo-category">
                  <h4>📈 Highest Win Rate</h4>
                  <div className="duo-grid">
                    {duosByWinPct.slice(0, 5).map((duo, idx) => (
                      <div key={`${duo.player1}-${duo.player2}`} className={`duo-card ${idx === 0 ? 'top-duo' : ''}`}>
                        <div className="duo-rank">#{idx + 1}</div>
                        <div className="duo-images">
                          <img src={getPlayerImage(duo.player1)} alt={duo.player1} />
                          <img src={getPlayerImage(duo.player2)} alt={duo.player2} />
                        </div>
                        <div className="duo-names">
                          <span><MemberName name={duo.player1}>{duo.player1}</MemberName></span>
                          <span className="amp">&</span>
                          <span><MemberName name={duo.player2}>{duo.player2}</MemberName></span>
                        </div>
                        <div className="duo-main-stat">
                          <span className="stat-value">{duo.winRate}%</span>
                          <span className="stat-label">Win Rate</span>
                        </div>
                        <div className="duo-matches">{duo.matches} matches • {duo.wins} wins</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Most Wins Duos */}
                <div className="duo-category">
                  <h4>🏆 Most Wins Together</h4>
                  <div className="duo-grid">
                    {duosByWins.slice(0, 5).map((duo, idx) => (
                      <div key={`${duo.player1}-${duo.player2}`} className={`duo-card ${idx === 0 ? 'top-duo' : ''}`}>
                        <div className="duo-rank">#{idx + 1}</div>
                        <div className="duo-images">
                          <img src={getPlayerImage(duo.player1)} alt={duo.player1} />
                          <img src={getPlayerImage(duo.player2)} alt={duo.player2} />
                        </div>
                        <div className="duo-names">
                          <span><MemberName name={duo.player1}>{duo.player1}</MemberName></span>
                          <span className="amp">&</span>
                          <span><MemberName name={duo.player2}>{duo.player2}</MemberName></span>
                        </div>
                        <div className="duo-main-stat">
                          <span className="stat-value">{duo.wins}</span>
                          <span className="stat-label">Wins</span>
                        </div>
                        <div className="duo-matches">{duo.matches} matches • {duo.winRate}% WR</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="no-data">
                <p>Not enough tracker data to identify defensive duos for this period</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
