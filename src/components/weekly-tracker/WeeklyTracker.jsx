import { useState, useMemo, useRef, useLayoutEffect, useEffect } from "react";
import matchData2026 from "../../data/attendance-data/2026.json";
import { config } from "../../leaderboard-config.js";
import { FieldViewModal } from "../field-view-modal";
import { fetchWeeklyTrackerSeason } from "../../services/supabase/data";
import { DataSourceBadge } from "../data-source-badge/DataSourceBadge";
import { LoadingShell } from "../loading-shell/LoadingShell";
import { hasRotatingGkPositionConflict } from "../../utils/rotatingGoalkeeper.js";
import { MemberName } from "../member-highlight";
import { useIsMember } from "../../context/member-context.js";

const matchDataByYear = {
  2026: matchData2026,
};

// Get available years from config
const trackerYears = config.ATTENDANCE?.TRACKER?.seasons || ["2026"];

// Format date like "4th Jan", "21st Feb", etc.
const formatDate = (dateStr) => {
  const [day, month] = dateStr.split("/");
  const dayNum = parseInt(day, 10);

  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const monthName = months[parseInt(month, 10) - 1];

  // Add ordinal suffix
  const suffix = (d) => {
    if (d > 3 && d < 21) return "th";
    switch (d % 10) {
      case 1:
        return "st";
      case 2:
        return "nd";
      case 3:
        return "rd";
      default:
        return "th";
    }
  };

  return `${dayNum}${suffix(dayNum)} ${monthName}`;
};

// Parse match id "DD-MM-YYYY" for chronological comparison (hover hint on player name)
const getMatchTime = (match) => {
  if (!match?.id) return 0;
  const parts = match.id.split("-");
  if (parts.length >= 3) {
    const [d, m, y] = parts;
    const t = new Date(`${y}-${m}-${d}`).getTime();
    return Number.isNaN(t) ? 0 : t;
  }
  return 0;
};

// Helper to get all player names from attendance object
const getAllPlayerNames = (attendance) => {
  if (!attendance || typeof attendance !== 'object') return [];
  
  const players = [];
  Object.values(attendance).forEach(teamPlayers => {
    if (Array.isArray(teamPlayers)) {
      teamPlayers.forEach(player => {
        if (player && player.name) {
          players.push(player.name);
        }
      });
    }
  });
  return players;
};

// Helper to check if a player is in attendance
const isPlayerInAttendance = (attendance, playerName) => {
  if (!attendance || typeof attendance !== 'object') return false;
  
  return Object.values(attendance).some(teamPlayers => {
    if (Array.isArray(teamPlayers)) {
      return teamPlayers.some(player => player && player.name === playerName);
    }
    return false;
  });
};

/** Quotes a CSV field only if it needs it (comma/quote/newline), doubling internal quotes. */
const csvField = (value) => {
  const str = String(value ?? "");
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
};

/** Most recent played match in the list (same rules as stats) — for initial horizontal scroll */
const getLatestPlayedMatchId = (matchList) => {
  let bestId = null;
  let bestT = -1;
  for (const m of matchList) {
    if (!m.matchPlayed || m.matchCancelled || m.isTournament) continue;
    const t = getMatchTime(m);
    if (t >= bestT) {
      bestT = t;
      bestId = m.id;
    }
  }
  return bestId;
};

/** Latest played (non-cancelled, non-tournament) match the player attended */
const getPlayerLastAttendedMatch = (player, matchList) => {
  let best = null;
  let bestT = -1;
  for (const m of matchList) {
    if (!m.matchPlayed || m.matchCancelled || m.isTournament) continue;
    if (!isPlayerInAttendance(m.attendance, player)) continue;
    const t = getMatchTime(m);
    if (t >= bestT) {
      bestT = t;
      best = m;
    }
  }
  return best;
};

// Helper to get player data from attendance
const getPlayerFromAttendance = (attendance, playerName) => {
  if (!attendance || typeof attendance !== 'object') return null;
  
  for (const teamPlayers of Object.values(attendance)) {
    if (Array.isArray(teamPlayers)) {
      const player = teamPlayers.find(p => p && p.name === playerName);
      if (player) return player;
    }
  }
  return null;
};

// Helper to get player's result (W/L/D) from match
const getPlayerResult = (match, playerName) => {
  if (!match.scoreline || !match.attendance) return null;
  
  const playerData = getPlayerFromAttendance(match.attendance, playerName);
  if (!playerData) return null;
  
  // Find which team the player was on
  let playerTeam = null;
  for (const [team, players] of Object.entries(match.attendance)) {
    if (Array.isArray(players) && players.some(p => p && p.name === playerName)) {
      playerTeam = team;
      break;
    }
  }
  
  if (!playerTeam) return null;
  
  const scores = Object.values(match.scoreline);
  if (scores.length < 2) return null;
  
  const teamIndex = Object.keys(match.scoreline).indexOf(playerTeam);
  const playerScore = scores[teamIndex];
  const opponentScore = scores[1 - teamIndex];
  
  if (playerScore > opponentScore) return "W";
  if (playerScore < opponentScore) return "L";
  return "D";
};

// Render scoreline with team colors
const renderScoreline = (scoreline) => {
  if (!scoreline || Object.keys(scoreline).length === 0) return null;
  
  return (
    <span className="scoreline-display">
      {Object.entries(scoreline).map(([team, score], idx, arr) => (
        <span key={team} className={idx === 0 ? "team-1-score" : "team-2-score"}>
          <span className={`team-score team-${team.toLowerCase()}`} title={team}>
            {score}
          </span>
          {idx < arr.length - 1 && <span className="score-separator">-</span>}
        </span>
      ))}
    </span>
  );
};

/** Table row for one player; gets the member highlight when it is the logged-in member's own row. */
const PlayerTr = ({ name, className, children }) => {
  const isMe = useIsMember(name);
  return <tr className={isMe ? `${className} member-row-highlight` : className}>{children}</tr>;
};

export const WeeklyTracker = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [trackerYear, setTrackerYear] = useState(
    config.ATTENDANCE?.TRACKER?.defaultSeason || "2026"
  );
  // Field view modal state
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [showFieldViewModal, setShowFieldViewModal] = useState(false);
  const [remoteMatchData, setRemoteMatchData] = useState(null);
  const [remoteError, setRemoteError] = useState("");
  const [isTrackerDataLoading, setIsTrackerDataLoading] = useState(() =>
    Boolean(config.SUPABASE?.enabled && config.SUPABASE?.readModules?.weeklyTracker)
  );
  const [snapshotPlayer, setSnapshotPlayer] = useState(null);
  const [snapshotTab, setSnapshotTab] = useState("overall");
  const [snapshotPerfMode, setSnapshotPerfMode] = useState(false);
  const tableScrollRef = useRef(null);

  // Load match data based on year
  const staticMatchData = matchDataByYear[trackerYear];
  const matchData = remoteMatchData || staticMatchData;
  const trackerSource =
    config.SUPABASE?.enabled &&
    config.SUPABASE?.readModules?.weeklyTracker &&
    remoteMatchData
      ? "supabase"
      : "json-fallback";
  const matches = Array.isArray(matchData?.matches) ? matchData.matches : [];
  const allPlayers = useMemo(() => {
    if (Array.isArray(matchData?.allPlayers)) {
      return matchData.allPlayers;
    }

    // Fallback for older/partial payloads that don't include allPlayers.
    const allPlayersSet = new Set();
    matches.forEach((match) => {
      getAllPlayerNames(match?.attendance).forEach((name) => allPlayersSet.add(name));
    });
    return Array.from(allPlayersSet).sort((a, b) => a.localeCompare(b));
  }, [matchData, matches]);

  useEffect(() => {
    if (!(config.SUPABASE?.enabled && config.SUPABASE?.readModules?.weeklyTracker)) {
      setRemoteMatchData(null);
      setRemoteError("");
      setIsTrackerDataLoading(false);
      return;
    }
    setIsTrackerDataLoading(true);
    fetchWeeklyTrackerSeason(trackerYear)
      .then((data) => {
        setRemoteMatchData(data);
        setRemoteError("");
        setIsTrackerDataLoading(false);
      })
      .catch((e) => {
        setRemoteMatchData(null);
        setRemoteError(e?.message || "Failed to load tracker data from Supabase.");
        setIsTrackerDataLoading(false);
      });
  }, [trackerYear]);

  // Filter players by search
  const filteredPlayers = useMemo(() => {
    if (!searchTerm.trim()) return allPlayers;
    const term = searchTerm.toLowerCase();
    return allPlayers.filter((player) => player.toLowerCase().includes(term));
  }, [searchTerm, allPlayers]);

  // Get only played matches (not cancelled, not tournaments)
  const playedMatches = useMemo(() => {
    return matches.filter((m) => m.matchPlayed && !m.matchCancelled && !m.isTournament);
  }, [matches]);

  const snapshotMatches = useMemo(() => {
    return [...playedMatches].sort((a, b) => getMatchTime(a) - getMatchTime(b));
  }, [playedMatches]);

  const snapshotMatchesByTab = useMemo(() => {
    return {
      overall: snapshotMatches,
      midweek: snapshotMatches.filter((m) => String(m.day).toLowerCase() === "midweek"),
      weekend: snapshotMatches.filter((m) => String(m.day).toLowerCase() === "weekend"),
    };
  }, [snapshotMatches]);

  useEffect(() => {
    if (!snapshotPlayer) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setSnapshotPlayer(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [snapshotPlayer]);

  useEffect(() => {
    if (snapshotPlayer) {
      setSnapshotTab("overall");
      setSnapshotPerfMode(false);
    }
  }, [snapshotPlayer]);

  const getSnapshotIndicator = (match, player, perfModeEnabled) => {
    const present = isPlayerInAttendance(match.attendance, player);
    if (!present) {
      return {
        className: "absent",
        label: "✗",
        title: "Absent",
        ariaLabel: "Absent",
      };
    }

    if (!perfModeEnabled) {
      return {
        className: "present",
        label: "✓",
        title: "Present",
        ariaLabel: "Present",
      };
    }

    const playerData = getPlayerFromAttendance(match.attendance, player);
    const result = getPlayerResult(match, player);
    const goals = Number(playerData?.goals || 0);

    const resultClass =
      result === "W" ? "result-w" : result === "L" ? "result-l" : result === "D" ? "result-d" : "present";
    const resultText = result || "✓";
    const summary = result === "W" ? "Won" : result === "L" ? "Lost" : result === "D" ? "Draw" : "Present";

    return {
      className: resultClass,
      label: goals > 0 ? String(goals) : resultText,
      title: goals > 0 ? `${summary} • ${goals} goal(s)` : summary,
      ariaLabel: goals > 0 ? `${summary}, ${goals} goals` : summary,
    };
  };

  // Calculate attendance stats for each player (only for played matches)
  const playerStats = useMemo(() => {
    return allPlayers.map((player) => {
      const attended = playedMatches.filter((m) =>
        isPlayerInAttendance(m.attendance, player)
      ).length;
      const percentage =
        playedMatches.length > 0
          ? Math.round((attended / playedMatches.length) * 100)
          : 0;
      return { player, attended, total: playedMatches.length, percentage };
    });
  }, [playedMatches, allPlayers]);

  // Sort players by attendance percentage (descending)
  const sortedPlayers = useMemo(() => {
    return [...filteredPlayers].sort((a, b) => {
      const statsA = playerStats.find((s) => s.player === a);
      const statsB = playerStats.find((s) => s.player === b);
      return (statsB?.percentage || 0) - (statsA?.percentage || 0);
    });
  }, [filteredPlayers, playerStats]);

  const lastAttendedLabelByPlayer = useMemo(() => {
    const map = new Map();
    for (const player of sortedPlayers) {
      const last = getPlayerLastAttendedMatch(player, matches);
      map.set(
        player,
        last ? `Last attended: ${formatDate(last.date)}` : "No played matches attended yet"
      );
    }
    return map;
  }, [sortedPlayers, matches]);

  // On open (mount) or season change: scroll so the latest played match column is in view
  useLayoutEffect(() => {
    const list = matchData?.matches ?? [];
    if (!list.length) return;
    const container = tableScrollRef.current;
    if (!container) return;

    const run = () => {
      const focusId = getLatestPlayedMatchId(list);
      // Room for sticky Player + % columns (see App.css .sticky-col / .attendance-stat)
      const stickyLeftPad = 190;

      if (!focusId) {
        container.scrollTo({
          left: Math.max(0, container.scrollWidth - container.clientWidth),
          behavior: "smooth",
        });
        return;
      }

      const safeId =
        typeof CSS !== "undefined" && typeof CSS.escape === "function"
          ? CSS.escape(focusId)
          : focusId.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      const th = container.querySelector(`th.match-col[data-match-id="${safeId}"]`);
      if (!th) return;

      const cRect = container.getBoundingClientRect();
      const thRect = th.getBoundingClientRect();
      const xInContent = thRect.left - cRect.left + container.scrollLeft;
      const targetLeft = Math.max(0, xInContent - stickyLeftPad);
      container.scrollTo({ left: targetLeft, behavior: "smooth" });
    };

    requestAnimationFrame(() => {
      requestAnimationFrame(run);
    });
  }, [trackerYear, matchData]);

  const getAttendanceClass = (percentage) => {
    if (percentage >= 80) return "attendance-high";
    if (percentage >= 50) return "attendance-medium";
    return "attendance-low";
  };

  // Get match status class for header styling
  const getMatchHeaderClass = (match) => {
    if (match.matchCancelled) return "match-cancelled";
    if (!match.matchPlayed) return "match-pending";
    let classes = "match-played";
    if (match.isTournament) {
      classes += " match-tournament";
    }
    // Add full house styling only for 2026+ seasons
    if (parseInt(trackerYear) >= 2026 && match.isFullHouse) {
      classes += " match-fullhouse";
    }
    if (hasRotatingGkPositionConflict(match)) {
      classes += " match-gk-conflict";
    }
    return classes;
  };

  // Render cell content based on match status
  const renderCellContent = (match, player) => {
    // Cancelled match - supersedes all other flags
    if (match.matchCancelled) {
      return (
        <div className="attendance-indicator">
          <span className="cancelled" title="Match Cancelled">
            🚫
          </span>
        </div>
      );
    }

    // Match not yet played
    if (!match.matchPlayed) {
      return (
        <div className="attendance-indicator">
          <span className="pending" title="Match Not Yet Played">
            —
          </span>
        </div>
      );
    }

    // Match was played - show attendance data
    const playerData = getPlayerFromAttendance(match.attendance, player);
    const wasPresent = playerData !== null;
    const result = getPlayerResult(match, player);

    return (
      <div className="attendance-indicator">
        {/* Result indicator (W/L/D) */}
        {result && (
          <span className={`result-badge result-${result.toLowerCase()}`}>
            {result}
          </span>
        )}
        {/* Attendance indicator (only show if no result or absent) */}
        {!wasPresent && <span className="cross">✗</span>}
        {/* Goal stats from player data */}
        {playerData?.goals > 0 && <span className="goal-badge">{playerData.goals}</span>}
        {playerData?.cleanSheet && <span className="cs-badge">🧤</span>}
        {playerData?.ownGoals > 0 && <span className="og-badge">OG</span>}
      </div>
    );
  };

  // Get cell class based on match status and attendance
  const getCellClass = (match, player) => {
    if (match.matchCancelled) return "match-cell cancelled";
    if (!match.matchPlayed) return "match-cell pending";

    const playerData = getPlayerFromAttendance(match.attendance, player);
    const wasPresent = playerData !== null;
    const result = getPlayerResult(match, player);

    let classes = "match-cell";
    classes += wasPresent ? " present" : " absent";
    if (result) classes += ` result-${result.toLowerCase()}`;
    
    // Add ONLOAN class for players on loan
    if (playerData?.groupStatus === "ONLOAN") {
      classes += " onloan";
    }

    return classes;
  };

  // Get cell tooltip
  const getCellTitle = (match, player) => {
    if (match.matchCancelled) return "Match Cancelled";
    if (!match.matchPlayed) return "Match Not Yet Played";

    const playerData = getPlayerFromAttendance(match.attendance, player);
    const wasPresent = playerData !== null;
    const result = getPlayerResult(match, player);

    if (wasPresent) {
      let tip =
        result === "W"
          ? "Won"
          : result === "L"
            ? "Lost"
            : result === "D"
              ? "Draw"
              : "Present";
      if (playerData?.goals > 0) tip += ` • ${playerData.goals} goal(s)`;
      if (playerData?.cleanSheet) tip += " • Clean Sheet";
      if (playerData?.ownGoals > 0) tip += " • Own Goal";
      if (playerData?.groupStatus === "ONLOAN") tip += " • On Loan";
      return tip;
    }
    return "Absent";
  };

  if (!config.ATTENDANCE?.TRACKER?.enabled) {
    return null;
  }

  if (isTrackerDataLoading) {
    return (
      <div className="attendance">
        <LoadingShell label="Loading weekly tracker..." minHeight={420} rows={6} />
      </div>
    );
  }

  return (
    <div className="attendance">
      <DataSourceBadge source={trackerSource} context="Weekly Tracker" />
      {/* Year Selector */}
      <div className="sub-tab-nav">
        <div className="attendance-year-selector">
          <label htmlFor="tracker-year-select">Season</label>
          <div className="select-wrapper">
            <select
              id="tracker-year-select"
              value={trackerYear}
              onChange={(e) => setTrackerYear(e.target.value)}
            >
              {trackerYears.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
            <span className="select-arrow">▼</span>
          </div>
        </div>
      </div>

      {remoteError && <div className="error-message">{remoteError}</div>}

      {matchData ? (
        <>
          {/* Search and Download */}
          <div className="tracker-actions">
            <div className="search-container">
              <input
                type="text"
                className="search-input"
                placeholder="Search players..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchTerm && (
                <button className="search-clear" onClick={() => setSearchTerm("")}>
                  ✕
                </button>
              )}
            </div>
            <button
              className="download-csv-btn-compact"
              onClick={() => {
                // Get all unique player names from all matches
                const allPlayersSet = new Set();
                matchData.matches.forEach((match) => {
                  if (match.attendance && typeof match.attendance === 'object') {
                    getAllPlayerNames(match.attendance).forEach(name => allPlayersSet.add(name));
                  }
                });
                
                // Sort players alphabetically
                const sortedPlayersCSV = Array.from(allPlayersSet).sort();
                
                // Keep exact tracker match order from UI (only played matches, excluding tournaments)
                const exportMatches = matchData.matches.filter(
                  (match) => match.matchPlayed && !match.matchCancelled && !match.isTournament
                );
                
                // Create CSV rows
                const csvRows = [];
                
                // Header row: Player, then all match dates
                csvRows.push(["Player", ...exportMatches.map((match) => match.date || match.id)].map(csvField).join(","));
                
                // For each player, create a row with 1 if they attended, blank if not
                sortedPlayersCSV.forEach((player) => {
                  const row = [player];
                  exportMatches.forEach((match) => {
                    const attended = match && isPlayerInAttendance(match.attendance, player);
                    row.push(attended ? "1" : "");
                  });
                  csvRows.push(row.map(csvField).join(","));
                });

                // Final row: per-match notes typed in Match Entry (blank where none were added)
                csvRows.push(
                  ["Notes", ...exportMatches.map((match) => match.matchNotes || "")]
                    .map(csvField)
                    .join(",")
                );

                // Create CSV content
                const csvContent = csvRows.join("\n");
                
                // Create blob and download
                const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
                const link = document.createElement("a");
                const url = URL.createObjectURL(blob);
                link.setAttribute("href", url);
                link.setAttribute("download", `attendance-tracker-${trackerYear}.csv`);
                link.style.visibility = "hidden";
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
              }}
              title="Download CSV"
            >
              📥 Download CSV
            </button>
          </div>

          {/* Stats Summary */}
          <div className="attendance-summary">
            <span>📊 {playedMatches.length} matches played</span>
            <span>
              📅 {matches.filter((m) => !m.matchPlayed && !m.matchCancelled).length}{" "}
              upcoming
            </span>
            <span>
              🚫 {matches.filter((m) => m.matchCancelled).length} cancelled
            </span>
            <span>
              🏠 {playedMatches.filter((m) => m.isFullHouse).length} full house
            </span>
            {matchData?.totalGoals !== undefined && (
              <span>⚽ {matchData.totalGoals} total goals</span>
            )}
            {matchData?.weekendGoals !== undefined && (
              <span>🏖️ {matchData.weekendGoals} weekend goals</span>
            )}
            {matchData?.weekdayGoals !== undefined && (
              <span>📅 {matchData.weekdayGoals} weekday goals</span>
            )}
          </div>

          {/* Attendance Table */}
          <div className="attendance-table-container" ref={tableScrollRef}>
            <table className="attendance-table">
              <thead>
                <tr>
                  <th className="player-col sticky-col">Player</th>
                  <th className="stat-col attendance-stat">%</th>
                  {matches.map((match) => {
                    const isFullHouse = parseInt(trackerYear) >= 2026 && match.isFullHouse;
                    const isClickable = config.ATTENDANCE?.TRACKER?.enableFieldViewModal && match.matchPlayed && !match.matchCancelled;
                    return (
                      <th
                        key={match.id}
                        data-match-id={match.id}
                        className={`match-col ${getMatchHeaderClass(match)}${isClickable ? ' clickable' : ''}`}
                        title={`${match.day} - ${match.date}${match.matchCancelled
                          ? " (Cancelled)"
                          : !match.matchPlayed
                            ? " (Not Yet Played)"
                            : match.isTournament
                              ? " (Tournament)"
                            : isFullHouse
                              ? " (Full House 🏠) - Click to view field"
                              : isClickable
                                ? " - Click to view field"
                                : ""
                          }`}
                        onClick={isClickable ? () => {
                          setSelectedMatch(match);
                          setShowFieldViewModal(true);
                        } : undefined}
                        style={isClickable ? { cursor: 'pointer' } : undefined}
                      >
                        <div className="match-header">
                          {match.matchPlayed && match.scoreline && renderScoreline(match.scoreline)}
                          {/* <span className="match-day">{match.day.slice(0, 3)}</span> */}
                          <span className="match-date">{formatDate(match.date)}</span>
                          {match.isTournament ? <span className="tournament-badge">{"\u{1F3C6}"}</span> : null}
                          {match.matchNotes?.trim() ? (
                            <span
                              className="match-notes-badge"
                              title={match.matchNotes.trim()}
                            >
                              note
                            </span>
                          ) : null}
                          {hasRotatingGkPositionConflict(match) ? (
                            <span
                              className="match-gk-conflict-badge"
                              title="A player is still marked GK for a team using a rotating keeper -- check Match Entry."
                            >
                              GK?
                            </span>
                          ) : null}
                          {/* {isFullHouse && <span className="fullhouse-badge">{"\u{1F3E0}"}</span>} */}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {sortedPlayers.map((player) => {
                  const stats = playerStats.find((s) => s.player === player);
                  return (
                    <PlayerTr key={player} name={player} className="player-row">
                      <td
                        className="player-name sticky-col"
                        title={lastAttendedLabelByPlayer.get(player)}
                      >
                        <button
                          type="button"
                          className="player-snapshot-trigger"
                          onClick={() => setSnapshotPlayer(player)}
                        >
                          <MemberName name={player}>{player}</MemberName>
                        </button>
                      </td>
                      <td
                        className={`stat attendance-stat ${getAttendanceClass(
                          stats?.percentage || 0
                        )}`}
                      >
                        {stats?.percentage || 0}%
                      </td>
                      {matches.map((match) => (
                        <td
                          key={match.id}
                          className={getCellClass(match, player)}
                          title={getCellTitle(match, player)}
                        >
                          {renderCellContent(match, player)}
                        </td>
                      ))}
                    </PlayerTr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Legend */}
          <div className="legend attendance-legend">
            <span>
              <span className="result-badge result-w">W</span> Won
            </span>
            <span>
              <span className="result-badge result-l">L</span> Lost
            </span>
            <span>
              <span className="result-badge result-d">D</span> Draw
            </span>
            <span>
              <span className="cross">✗</span> Absent
            </span>
            <span>
              <span className="pending">—</span> Not Played
            </span>
            <span>
              <span className="cancelled">🚫</span> Cancelled
            </span>
            <span>
              <span className="goal-badge">2</span> Goals
            </span>
            <span>🧤 Clean Sheet</span>
            <span>
              <span className="og-badge">OG</span> Own Goal
            </span>
            <span>
              <span className="onloan-indicator"></span> On Loan
            </span>
            {parseInt(trackerYear) >= 2026 && (
              <span>
                <span className="fullhouse-indicator">🏠</span> Full House
              </span>
            )}
            <span>
              <span className="tournament-badge legend-tournament-badge">🏆</span> Tournament
            </span>
          </div>
        </>
      ) : (
        <div className="attendance-no-data">
          <p>No tracker data available for {trackerYear}</p>
        </div>
      )}

      {/* Field View Modal */}
      {config.ATTENDANCE?.TRACKER?.enableFieldViewModal && showFieldViewModal && selectedMatch && (
        <FieldViewModal
          match={selectedMatch}
          onClose={() => {
            setShowFieldViewModal(false);
            setSelectedMatch(null);
          }}
        />
      )}

      {snapshotPlayer && (
        <div
          className="player-snapshot-overlay"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSnapshotPlayer(null);
          }}
        >
          <div
            className="player-snapshot-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="player-snapshot-title"
          >
            <div className="player-snapshot-head">
              <h3 id="player-snapshot-title">
                <MemberName name={snapshotPlayer}>{snapshotPlayer}</MemberName> attendance snapshot
              </h3>
              <button
                type="button"
                className="player-snapshot-close"
                onClick={() => setSnapshotPlayer(null)}
                aria-label="Close snapshot"
              >
                ✕
              </button>
            </div>
            <p className="player-snapshot-summary">
              {(snapshotMatchesByTab[snapshotTab] || []).filter((m) =>
                isPlayerInAttendance(m.attendance, snapshotPlayer)
              ).length}
              {" / "}
              {(snapshotMatchesByTab[snapshotTab] || []).length} attended
            </p>
            <div className="player-snapshot-mode-row">
              <label className="player-snapshot-mode-toggle">
                <input
                  type="checkbox"
                  checked={snapshotPerfMode}
                  onChange={(e) => setSnapshotPerfMode(e.target.checked)}
                />
                <span>Perf mode</span>
              </label>
            </div>
            <div className="player-snapshot-tabs">
              <button
                type="button"
                className={`player-snapshot-tab ${snapshotTab === "overall" ? "active" : ""}`}
                onClick={() => setSnapshotTab("overall")}
              >
                Overall
              </button>
              <button
                type="button"
                className={`player-snapshot-tab ${snapshotTab === "midweek" ? "active" : ""}`}
                onClick={() => setSnapshotTab("midweek")}
              >
                Midweek
              </button>
              <button
                type="button"
                className={`player-snapshot-tab ${snapshotTab === "weekend" ? "active" : ""}`}
                onClick={() => setSnapshotTab("weekend")}
              >
                Weekend
              </button>
            </div>
            <div className="player-snapshot-grid" aria-label="Attendance timeline">
              {(snapshotMatchesByTab[snapshotTab] || []).map((match) => {
                const indicator = getSnapshotIndicator(match, snapshotPlayer, snapshotPerfMode);
                return (
                  <span
                    key={match.id}
                    className={`player-snapshot-dot ${indicator.className}`}
                    title={indicator.title}
                    aria-label={indicator.ariaLabel}
                  >
                    {indicator.label}
                  </span>
                );
              })}
              {(snapshotMatchesByTab[snapshotTab] || []).length === 0 && (
                <span className="player-snapshot-empty">No played matches</span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

