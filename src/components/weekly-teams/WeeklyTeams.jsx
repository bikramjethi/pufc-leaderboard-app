import { Select } from "../ui/index.js";
import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { config } from "../../leaderboard-config.js";
import { fetchSeasonMatches } from "../../services/supabase/data";
import { useRemoteSeasonResource } from "../../hooks/useRemoteSeasonResource.js";
import { DataSourceBadge } from "../data-source-badge/DataSourceBadge";
import { LoadingShell } from "../loading-shell/LoadingShell";
import { hasRotatingGkPositionConflict } from "../../utils/rotatingGoalkeeper.js";
import { MemberName } from "../member-highlight";
import { useAllLineups } from "../../hooks/useAllLineups.js";
import { formatWhen } from "../../utils/feed.js";
import { localDateIso, lineupToTeams, matchDateToIso } from "../../utils/lineup.js";
import "./WeeklyTeams.css";

// Import attendance data dynamically
const attendanceModules = import.meta.glob("../../data/attendance-data/*.json", { eager: true });

// Position coordinates on a football field (percentage-based)
const POSITION_COORDS = {
  team1: {
    GK: { x: 8, y: 50 },
    LB: { x: 22, y: 20 },
    CB: { x: 22, y: 50 },
    RB: { x: 22, y: 80 },
    LWB: { x: 22, y: 15 },
    RWB: { x: 22, y: 85 },
    LM: { x: 36, y: 20 },
    CM: { x: 36, y: 50 },
    RM: { x: 36, y: 80 },
    CDM: { x: 30, y: 50 },
    CAM: { x: 42, y: 50 },
    LW: { x: 44, y: 20 },
    RW: { x: 44, y: 80 },
    ST: { x: 46, y: 50 },
  },
  team2: {
    GK: { x: 92, y: 50 },
    RB: { x: 78, y: 20 },
    CB: { x: 78, y: 50 },
    LB: { x: 78, y: 80 },
    RWB: { x: 78, y: 15 },
    LWB: { x: 78, y: 85 },
    RM: { x: 64, y: 20 },
    CM: { x: 64, y: 50 },
    LM: { x: 64, y: 80 },
    CDM: { x: 70, y: 50 },
    CAM: { x: 58, y: 50 },
    RW: { x: 56, y: 20 },
    LW: { x: 56, y: 80 },
    ST: { x: 54, y: 50 },
  },
};

// Get team color class
const getTeamColorClass = (teamColor) => {
  const color = teamColor?.toUpperCase();
  switch (color) {
    case "RED": return "team-red";
    case "BLUE": return "team-blue";
    case "BLACK": return "team-black";
    case "WHITE": return "team-white";
    case "YELLOW": return "team-yellow";
    default: return "team-default";
  }
};

// Format date for display
const formatDate = (dateStr) => {
  if (!dateStr) return "";
  const parts = dateStr.split(/[-/]/);
  if (parts.length !== 3) return dateStr;
  const [day, month] = parts;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${parseInt(day)} ${months[parseInt(month) - 1]}`;
};

// Format date for short display
const formatShortDate = (dateStr) => {
  if (!dateStr) return "";
  const parts = dateStr.split(/[-/]/);
  if (parts.length !== 3) return dateStr;
  const [day, month] = parts;
  return `${day}/${month}`;
};

const isWeeklyTeamsSeasonRemote = (season) => Boolean(config.SUPABASE?.enabled) && Number(season) >= 2026;

/**
 * `onEditLineup(matchId)` (optional) opens Create Lineup on that match; pass it only for people who may save a lineup.
 * A match that has not been played shows its saved lineup, tagged "Provisional".
 */
export const WeeklyTeams = ({ onEditLineup = null }) => {
  const availableSeasons = config.WEEKLY_TEAMS?.seasons || ["2026"];
  const defaultSeason = config.WEEKLY_TEAMS?.defaultSeason || availableSeasons[0];
  
  const [selectedSeason, setSelectedSeason] = useState(defaultSeason);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
  const carouselRef = useRef(null);
  const matchRefs = useRef({});
  
  // Load attendance data for selected season
  const seasonData = useMemo(() => {
    for (const [key, module] of Object.entries(attendanceModules)) {
      if (key.includes(`/${selectedSeason}.json`)) {
        return module.default || module;
      }
    }
    return null;
  }, [selectedSeason]);

  const weeklyTeamsSeasons = useMemo(() => [selectedSeason], [selectedSeason]);
  const { dataBySeason: remoteMatchesBySeason, isLoading: isMatchesLoading } = useRemoteSeasonResource({
    seasons: weeklyTeamsSeasons,
    isSeasonRemote: isWeeklyTeamsSeasonRemote,
    fetcher: fetchSeasonMatches,
  });
  const remoteMatches = remoteMatchesBySeason[selectedSeason] || null;

  // Get played matches (including cancelled) sorted by date ascending (oldest first, newest last)
  const matches = useMemo(() => {
    const sourceMatches = Array.isArray(remoteMatches) ? remoteMatches : seasonData?.matches;
    if (!sourceMatches) return [];
    
    // Parse date string to Date object for sorting
    const parseDate = (dateStr) => {
      const [day, month, year] = dateStr.split(/[-/]/);
      return new Date(year, parseInt(month) - 1, parseInt(day));
    };
    
    // Get all matches and sort by date ascending (oldest first, newest on right)
    return [...sourceMatches].sort((a, b) => {
      return parseDate(a.date) - parseDate(b.date);
    });
  }, [seasonData, remoteMatches]);

  // Find the index of the latest played match (not cancelled) - will be towards the end
  const latestPlayedMatchIndex = useMemo(() => {
    // Search from the end to find the most recent played match
    for (let i = matches.length - 1; i >= 0; i--) {
      if (matches[i].matchPlayed && !matches[i].matchCancelled) {
        return i;
      }
    }
    return matches.length - 1; // Default to last match
  }, [matches]);

  // Get current match
  const currentMatch = useMemo(() => {
    return matches[currentMatchIndex] || null;
  }, [matches, currentMatchIndex]);

  // Scroll the active match into view
  const scrollToActiveMatch = useCallback((index) => {
    const matchElement = matchRefs.current[index];
    if (matchElement && carouselRef.current) {
      const container = carouselRef.current;
      const elementLeft = matchElement.offsetLeft;
      const elementWidth = matchElement.offsetWidth;
      const containerWidth = container.offsetWidth;
      
      // Calculate scroll position to center the element
      const scrollLeft = elementLeft - (containerWidth / 2) + (elementWidth / 2);
      
      container.scrollTo({
        left: Math.max(0, scrollLeft),
        behavior: 'smooth'
      });
    }
  }, []);

  // Reset to latest played match when season changes
  useEffect(() => {
    setCurrentMatchIndex(latestPlayedMatchIndex);
  }, [selectedSeason, latestPlayedMatchIndex]);

  // Scroll to active match when index changes
  useEffect(() => {
    // Small delay to ensure DOM is updated
    const timer = setTimeout(() => {
      scrollToActiveMatch(currentMatchIndex);
    }, 100);
    return () => clearTimeout(timer);
  }, [currentMatchIndex, scrollToActiveMatch]);

  // Saved lineups for matches that are still to be played (read-only here; edited in Create Lineup).
  const lineupsByMatch = useAllLineups(isWeeklyTeamsSeasonRemote(selectedSeason));
  const provisional = useMemo(() => {
    if (!currentMatch || currentMatch.matchPlayed || currentMatch.matchCancelled || currentMatch.isTournament) return null;
    const lineup = lineupsByMatch[currentMatch.id];
    if (!lineup) return null;
    const lineupTeams = lineupToTeams(lineup.payload).map((team) => ({ ...team, score: 0, rotatingGoalie: false }));
    return lineupTeams.some((team) => team.players.length > 0) ? { lineup, teams: lineupTeams } : null;
  }, [currentMatch, lineupsByMatch]);

  // The first coming match that has a saved lineup, so it can be offered from any other match.
  const nextLineupIndex = useMemo(() => {
    const today = localDateIso();
    return matches.findIndex(
      (match) =>
        !match.matchPlayed && !match.matchCancelled && !match.isTournament && matchDateToIso(match.date) >= today && lineupsByMatch[match.id]
    );
  }, [matches, lineupsByMatch]);

  // Extract teams from match attendance (or from the saved lineup of a match not played yet)
  const teams = useMemo(() => {
    if (provisional) return provisional.teams;
    if (!currentMatch?.attendance) return [];
    const team1Rotating = !!currentMatch.team1RotatingGoalie;
    const team2Rotating = !!currentMatch.team2RotatingGoalie;
    const teamEntries = Object.entries(currentMatch.attendance).filter(
      ([, players]) => Array.isArray(players)
    );
    return teamEntries.map(([teamColor, players], index) => ({
      color: teamColor,
      players: players || [],
      side: index === 0 ? "team1" : "team2",
      score: currentMatch.scoreline?.[teamColor] ?? 0,
      rotatingGoalie: index === 0 ? team1Rotating : team2Rotating,
    }));
  }, [currentMatch, provisional]);

  const hasGkConflict = hasRotatingGkPositionConflict(currentMatch);

  // Offsets (in %) for duplicate positions so players don't overlap
  const DUPLICATE_POSITION_OFFSET_Y = 8;
  const DUPLICATE_POSITION_OFFSET_X = 4;
const STRIKER_DUPLICATE_OFFSET_Y = 14;
const GK_CONFLICT_OFFSET_Y = 14;

  // Get base position for a player (no duplicate offset)
  const getPlayerPosition = (player, side) => {
    const pos = player.position?.toUpperCase();
    const coords = POSITION_COORDS[side];
    if (pos && coords[pos]) {
      return { ...coords[pos] };
    }
    return null;
  };

  const getPositionOffset = (positionCode, duplicateIndex, duplicateCount) => {
    if (duplicateCount <= 1) return { x: 0, y: 0 };
    const spread = duplicateIndex - (duplicateCount - 1) / 2;
    if (positionCode === "ST") {
      // Strikers sit close together near the box, so a Y-only offset left two
      // markers stacked on the same X -- the lower one's circle landed right
      // under the upper one's name tag, hiding it. Spread diagonally instead.
      return { x: spread * DUPLICATE_POSITION_OFFSET_X, y: spread * STRIKER_DUPLICATE_OFFSET_Y };
    }
    return {
      x: spread * DUPLICATE_POSITION_OFFSET_X,
      y: spread * DUPLICATE_POSITION_OFFSET_Y,
    };
  };

  // Navigate to previous (older) match - left arrow
  const goToPrevMatch = () => {
    if (currentMatchIndex > 0) {
      setCurrentMatchIndex(currentMatchIndex - 1);
    }
  };

  // Navigate to next (newer) match - right arrow
  const goToNextMatch = () => {
    if (currentMatchIndex < matches.length - 1) {
      setCurrentMatchIndex(currentMatchIndex + 1);
    }
  };

  // Handle season change
  const handleSeasonChange = (e) => {
    setSelectedSeason(e.target.value);
  };

  // Check if match was cancelled or is a tournament
  const isCancelled = currentMatch?.matchCancelled;
  const isPlayed = currentMatch?.matchPlayed;
  const isTournament = currentMatch?.isTournament === true;
  
  // For seasons prior to 2026, check if match data is backfilled
  const isPriorSeason = parseInt(selectedSeason) < 2026;
  const isBackfilled = currentMatch?.isBackfilled === true;
  const needsBackfill = isPriorSeason && isPlayed && !isCancelled && !isTournament && !isBackfilled;
  const weeklyTeamsSource = Array.isArray(remoteMatches) ? "supabase" : "json-fallback";

  if (isMatchesLoading) {
    return (
      <div className="weekly-teams">
        <LoadingShell label="Loading weekly teams..." minHeight={360} />
      </div>
    );
  }

  return (
    <div className="weekly-teams">
      <DataSourceBadge source={weeklyTeamsSource} context="Weekly Teams" />
      {/* Header */}
      <div className="wt-header">
        <div className="wt-title">
          <h2>⚽ Weekly Teams</h2>
          <p className="wt-subtitle">Match lineups and player positions</p>
        </div>
        <div className="wt-season-selector">
          <span className="season-label">Season</span>
          <Select
            className="season-select"
            value={selectedSeason}
            onChange={handleSeasonChange}
          >
            {availableSeasons.map((season) => (
              <option key={season} value={season}>
                {season}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* Match Carousel */}
      {matches.length > 0 ? (
        <>
          <div className="wt-carousel">
            <button
              className="carousel-btn prev"
              onClick={goToPrevMatch}
              disabled={currentMatchIndex <= 0}
              aria-label="Previous match (older)"
            >
              ‹
            </button>
            
            <div className="carousel-matches" ref={carouselRef}>
              {matches.map((match, idx) => {
                const isActive = idx === currentMatchIndex;
                const isCancelledMatch = match.matchCancelled;
                const isTournamentMatch = match.isTournament === true;
                const isPlayedMatch = match.matchPlayed && !match.matchCancelled;
                
                return (
                  <button
                    key={match.id || match.date}
                    ref={(el) => { matchRefs.current[idx] = el; }}
                    className={`carousel-match ${isActive ? "active" : ""} ${isCancelledMatch ? "cancelled" : ""} ${isTournamentMatch ? "tournament" : ""} ${!isPlayedMatch && !isCancelledMatch ? "pending" : ""}`}
                    onClick={() => setCurrentMatchIndex(idx)}
                    title={`${formatDate(match.date)} - ${match.day}${isCancelledMatch ? " (Cancelled)" : ""}${isTournamentMatch ? " (Tournament)" : ""}${!isPlayedMatch && !isCancelledMatch && !isTournamentMatch ? " (Pending)" : ""}`}
                  >
                    <span className="match-date-short">{formatShortDate(match.date)}</span>
                    <span className="match-day-badge">{match.day?.charAt(0)}</span>
                    {isCancelledMatch && <span className="cancelled-badge">✕</span>}
                    {isTournamentMatch && <span className="tournament-badge">🏆</span>}
                    {!isPlayedMatch && !isCancelledMatch && !isTournamentMatch && lineupsByMatch[match.id] ? (
                      <span className="lineup-saved-badge" title="Provisional lineup saved">📝</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            
            <button
              className="carousel-btn next"
              onClick={goToNextMatch}
              disabled={currentMatchIndex >= matches.length - 1}
              aria-label="Next match (newer)"
            >
              ›
            </button>
          </div>

          {nextLineupIndex >= 0 && nextLineupIndex !== currentMatchIndex ? (
            <button type="button" className="wt-next-lineup" onClick={() => setCurrentMatchIndex(nextLineupIndex)}>
              📝 Provisional lineup for {formatDate(matches[nextLineupIndex].date)} · view
            </button>
          ) : null}

          {/* Match Info Header */}
          <div className="wt-match-info">
            <div className="match-date-full">
              <span className="date">{formatDate(currentMatch?.date)}</span>
              <span className="day-badge">{currentMatch?.day}</span>
              {currentMatch?.isFullHouse && <span className="fullhouse-badge">🏠 Full House</span>}
            </div>
            
            {!isCancelled && isPlayed && (
              <div className="match-scoreline-header">
                {teams.map((team, idx) => (
                  <span key={team.color} className={`team-score ${getTeamColorClass(team.color)}`}>
                    {team.color} {team.score}
                    {idx === 0 && teams.length > 1 && <span className="score-sep">-</span>}
                  </span>
                ))}
              </div>
            )}
            
            {isCancelled && (
              <div className="match-cancelled-badge">
                <span className="cancelled-icon">⚠️</span>
                <span className="cancelled-text">Match Cancelled</span>
              </div>
            )}
          </div>

          {/* Field View or Cancelled Message or Tournament Message or Backfill Message */}
          {isCancelled ? (
            <div className="wt-cancelled-view">
              <div className="cancelled-content">
                <span className="cancelled-emoji">🚫</span>
                <h3>Match Cancelled</h3>
                <p>This match was not played on {formatDate(currentMatch?.date)}</p>
              </div>
            </div>
          ) : isTournament ? (
            <div className="wt-cancelled-view tournament-view">
              <div className="cancelled-content">
                <span className="cancelled-emoji">🏆</span>
                <h3>Tournament Week</h3>
                <p>Round-robin tournament day - individual match stats not tracked</p>
              </div>
            </div>
          ) : needsBackfill ? (
            <div className="wt-cancelled-view">
              <div className="cancelled-content">
                <span className="cancelled-emoji">📋</span>
                <h3>Match data not backfilled yet</h3>
                <p>Lineup data for this match is not available yet</p>
              </div>
            </div>
          ) : (isPlayed || provisional) && teams.length > 0 ? (
            <div className="wt-field-view">
              {provisional ? (
                <div className="wt-provisional" role="note">
                  <span className="wt-provisional__tag">Provisional</span>
                  <span>
                    Last edited by {provisional.lineup.editorName ?? "PUFC admin"} {formatWhen(provisional.lineup.updatedAt)}. Teams can change until the game is played.
                  </span>
                  {onEditLineup ? (
                    <button type="button" className="wt-provisional__edit" onClick={() => onEditLineup(currentMatch.id)}>
                      Edit lineup
                    </button>
                  ) : null}
                </div>
              ) : null}
              {/* Football Field */}
              <div className="wt-football-field">
                {/* Field markings */}
                <div className="wt-field-grass">
                  <div className="wt-center-line"></div>
                  <div className="wt-center-circle"></div>
                  <div className="wt-penalty-area left"></div>
                  <div className="wt-penalty-area right"></div>
                  <div className="wt-goal-area left"></div>
                  <div className="wt-goal-area right"></div>
                  <div className="wt-goal left"></div>
                  <div className="wt-goal right"></div>
                </div>

                {/* Rotating GK placeholder (only for team with flag set) */}
                {teams.map((team) => {
                  if (!team.rotatingGoalie) return null;
                  const gkCoords = POSITION_COORDS[team.side].GK;
                  return (
                    <div
                      key={`${team.color}-rotating-gk`}
                      className={`wt-player-marker wt-rotating-gk-placeholder ${getTeamColorClass(team.color)}`}
                      style={{ left: `${gkCoords.x}%`, top: `${gkCoords.y}%` }}
                      title="Rotating goalkeeper"
                    >
                      <div className="wt-player-circle">
                        <span className="wt-player-position">GK</span>
                      </div>
                      <div className="wt-player-name-tag">Rotating GK</div>
                    </div>
                  );
                })}

                {/* Players */}
                {teams.map((team) => {
                  const posCount = {};
                  (team.players || []).forEach((p) => {
                    const pos = (p.position || "").toUpperCase();
                    if (pos) posCount[pos] = (posCount[pos] || 0) + 1;
                  });
                  const posIndex = {};
                  return (team.players || []).map((player, playerIdx) => {
                    const isGkConflict =
                      team.rotatingGoalie && (player.position || "").toUpperCase() === "GK";
                    const basePosition = getPlayerPosition(player, team.side);
                    if (!basePosition) return null;
                    const pos = (player.position || "").toUpperCase();
                    const idx = posIndex[pos] ?? 0;
                    posIndex[pos] = idx + 1;
                    const total = posCount[pos] || 1;
                    const { x: offsetX, y: offsetY } = getPositionOffset(pos, idx, total);
                    const position = {
                      ...basePosition,
                      x: basePosition.x + offsetX,
                      // Nudge away from the rotating-GK placeholder, which sits at the
                      // exact same coords, so a conflicted player isn't hidden under it.
                      y: basePosition.y + offsetY + (isGkConflict ? GK_CONFLICT_OFFSET_Y : 0),
                    };
                    const isOnLoan = player.groupStatus === "ONLOAN";
                    const isRotatedGoalie = !!player.rotatedGoalie;
                    const hasGoals = player.goals > 0;
                    const hasOwnGoals = player.ownGoals > 0;
                    const hasCleanSheet = player.cleanSheet;

                    return (
                      <div
                        key={`${team.color}-${player.name}-${playerIdx}`}
                        className={`wt-player-marker ${getTeamColorClass(team.color)} ${isOnLoan ? "onloan" : ""} ${isRotatedGoalie ? "rotated-goalie" : ""} ${isGkConflict ? "gk-conflict" : ""}`}
                        style={{
                          left: `${position.x}%`,
                          top: `${position.y}%`,
                        }}
                        title={`${player.name} (${player.position || "?"})${isRotatedGoalie ? " - rotated in goal" : ""}${isGkConflict ? " - marked GK while team uses a rotating keeper" : ""}`}
                      >
                        <div className="wt-player-circle">
                          <span className="wt-player-position">{player.position || "?"}</span>
                        </div>
                        <div className="wt-player-name-tag">
                          <MemberName name={player.name}>{player.name}</MemberName>
                        </div>
                        {isGkConflict && (
                          <span className="wt-stat-badge gk-conflict-badge" title="Marked GK while team uses a rotating keeper">
                            GK?
                          </span>
                        )}
                        {isRotatedGoalie && (
                          <span className="wt-stat-badge rotated-gk-badge" title="Rotated as goalkeeper">
                            RG
                          </span>
                        )}
                        <div className="wt-player-stats-badges">
                          {hasGoals && (
                            <span className="wt-stat-badge goal-stat" title={`${player.goals} goal(s)`}>
                              ⚽ {player.goals}
                            </span>
                          )}
                          {hasCleanSheet && (
                            <span className="wt-stat-badge cs-stat" title="Clean Sheet">
                              🧤
                            </span>
                          )}
                          {hasOwnGoals && (
                            <span className="wt-stat-badge og-stat" title={`${player.ownGoals} own goal(s)`}>
                              OG
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  });
                })}
              </div>

              {/* Legend */}
              {provisional ? null : (
              <div className="wt-legend">
                <span className="legend-item">
                  <span className="legend-marker onloan-marker"></span> On Loan
                </span>
                <span className="legend-item">
                  <span className="legend-marker rotated-goalie-marker"></span> Rotated GK
                </span>
                {hasGkConflict && (
                  <span className="legend-item">
                    <span className="legend-badge gk-conflict">GK?</span> Marked GK on a rotating-keeper team
                  </span>
                )}
                <span className="legend-item">
                  <span className="legend-icon">⚽</span> Goals
                </span>
                <span className="legend-item">
                  <span className="legend-icon">🧤</span> Clean Sheet
                </span>
                <span className="legend-item">
                  <span className="legend-badge og">OG</span> Own Goal
                </span>
              </div>
              )}
            </div>
          ) : (
            <div className="wt-no-data">
              <p>No lineup data available for this match</p>
            </div>
          )}
        </>
      ) : (
        <div className="wt-no-data">
          <p>No matches found for {selectedSeason} season</p>
        </div>
      )}
    </div>
  );
};

