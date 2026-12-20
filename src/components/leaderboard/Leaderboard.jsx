import { useState, useMemo, useEffect, useRef } from "react";
import { Row } from "./Row.jsx";
import { ComparePanel } from "./ComparePanel.jsx";
import { PlayerModal } from "../player-modal";
import { config } from "../../leaderboard-config.js";
import { tickerMessages } from "../../ticker-messages.js";
import { fetchSeasonMatches } from "../../services/supabase/data";
import { DataSourceBadge } from "../data-source-badge/DataSourceBadge";
import {
  getVisibleStatsLeaderboardTableColumns,
  isStatsLeaderboardShowAllQueryActive,
  mergeStatsLeaderboardColumnConfig,
  resolveVisibleSortKey,
} from "../../utils/stats-leaderboard-columns.js";
import { isMemberPlayer } from "../../utils/member-match.js";
import {
  getLowMatchesSeparator,
  isLowMatchesPlayer,
  splitByMatchesPlayed,
} from "../../utils/stats-leaderboard-low-matches.js";

const attendanceDataModules = import.meta.glob("../../data/attendance-data/20*.json", {
  eager: true,
});

const POSITION_BUCKETS = {
  ST: new Set(["ST"]),
  MID: new Set(["LM", "CM", "RM"]),
  DEF: new Set(["LB", "CB", "RB", "GK"]),
};
const BUCKET_PRIORITY = ["DEF", "MID", "ST"];

const getDayBucket = (match) => {
  const raw = String(match?.day || "").trim().toLowerCase();
  if (raw === "midweek") return "weekday";
  if (raw === "weekend") return "weekend";
  return null;
};

const getSeasonAttendanceFromStatic = (season) => {
  for (const [path, mod] of Object.entries(attendanceDataModules)) {
    if (path.endsWith(`/${season}.json`)) return mod.default || mod;
  }
  return null;
};

// Helper to calculate percentages
const calcPercentages = (player) => {
  const total = player.wins + player.draws + player.losses;
  return {
    ...player,
    winPct: total > 0 ? (player.wins / total) * 100 : 0,
    lossPct: total > 0 ? (player.losses / total) * 100 : 0,
  };
};

export const Leaderboard = ({
  players,
  allSeasonData,
  isAllTime = false,
  selectedYear = null,
  seasonSourceMap = {},
  memberName = null,
}) => {
  const [sortKey, setSortKey] = useState(config.DEFAULT_SORT_KEY);
  const [sortDirection, setSortDirection] = useState(config.DEFAULT_SORT_DIR);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedPlayers, setSelectedPlayers] = useState([]);
  const [modalPlayer, setModalPlayer] = useState(null);
  const [statsView, setStatsView] = useState("overall"); // "overall", "weekday", "weekend"
  const [seasonMatches, setSeasonMatches] = useState(null);
  const leaderboardSource = useMemo(() => {
    if (!selectedYear || selectedYear === "all-time") {
      const sources = new Set(Object.values(seasonSourceMap));
      if (sources.size > 1) return "mixed";
      return sources.has("supabase") ? "supabase" : "json-fallback";
    }
    return seasonSourceMap[String(selectedYear)] || "json-fallback";
  }, [selectedYear, seasonSourceMap]);

  // Check if any player has weekend/weekday stats (for 2026+)
  const hasDetailedStats = useMemo(() => {
    return players.some(player => player.weekendStats && player.weekdayStats);
  }, [players]);

  // Check if any player has the ownGoals key to conditionally show OG column
  const hasOwnGoals = useMemo(() => {
    return players.some(player => player.ownGoals !== undefined);
  }, [players]);

  const [showAllStatsFromQuery, setShowAllStatsFromQuery] = useState(() =>
    isStatsLeaderboardShowAllQueryActive()
  );

  useEffect(() => {
    const sync = () => setShowAllStatsFromQuery(isStatsLeaderboardShowAllQueryActive());
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  const columnVisibility = useMemo(
    () =>
      mergeStatsLeaderboardColumnConfig(config.STATS_LEADERBOARD, {
        forceAllColumnsVisible: showAllStatsFromQuery,
      }),
    [showAllStatsFromQuery]
  );

  const columns = useMemo(
    () => getVisibleStatsLeaderboardTableColumns(columnVisibility, hasOwnGoals),
    [columnVisibility, hasOwnGoals]
  );

  // Reset statsView when year changes
  useEffect(() => {
    setStatsView("overall");
  }, [selectedYear]);

  useEffect(() => {
    if (!selectedYear || selectedYear === "all-time") {
      setSeasonMatches(null);
      return;
    }
    const seasonNum = Number(selectedYear);
    if (!Number.isFinite(seasonNum) || seasonNum < 2026 || !config.SUPABASE?.enabled) {
      setSeasonMatches(null);
      return;
    }

    let cancelled = false;
    fetchSeasonMatches(seasonNum)
      .then((rows) => {
        if (cancelled) return;
        setSeasonMatches(rows || []);
      })
      .catch(() => {
        if (cancelled) return;
        setSeasonMatches([]);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedYear]);

  useEffect(() => {
    const validKeys = new Set(columns.map((c) => c.key));
    if (!validKeys.has(sortKey)) {
      const next = resolveVisibleSortKey(config.DEFAULT_SORT_KEY, columns, "matches");
      setSortKey(next);
      setSortDirection(next === "name" ? "asc" : "desc");
    }
  }, [columns, sortKey]);

  const handlePlayerClick = (player) => {
    if (config.ENABLE_PLAYER_MODAL) {
      setModalPlayer(player);
    }
  };

  const closeModal = () => setModalPlayer(null);

  const handlePlayerSelect = (player) => {
    if (!config.ENABLE_COMPARISON) return;
    
    setSelectedPlayers((prev) => {
      const isSelected = prev.some((p) => p.id === player.id);
      if (isSelected) {
        return prev.filter((p) => p.id !== player.id);
      }
      if (prev.length >= config.MAX_COMPARE_PLAYERS) {
        return [prev[1], player]; // Replace oldest selection
      }
      return [...prev, player];
    });
  };

  const clearComparison = () => setSelectedPlayers([]);

  // Clear selection when players data changes (season switch)
  useEffect(() => {
    setSelectedPlayers([]);
  }, [players]);

  const handleSort = (key) => {
    if (sortKey === key) {
      // Toggle direction if same column
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      // New column: default to desc for numeric, asc for text
      setSortKey(key);
      setSortDirection(key === "name" ? "asc" : "desc");
    }
  };

  // Transform players based on selected statsView (overall, weekday, weekend).
  // Each tab only lists players with at least one match in that scope.
  // The "Others" aggregate row is not a real player, so it never appears on the dashboard.
  const transformedPlayers = useMemo(() => {
    const atLeastOneMatch = (p) => (Number(p.matches) || 0) >= 1;
    const roster = players.filter((p) => p.name !== "Others");

    if (statsView === "overall" || !hasDetailedStats) {
      return roster.filter(atLeastOneMatch);
    }

    return roster
      .map((player) => {
        const periodStats =
          statsView === "weekday" ? player.weekdayStats : player.weekendStats;
        if (!periodStats) return null;
        const matches = Number(periodStats.matches) || 0;
        if (matches < 1) return null;

        return {
          ...player,
          matches,
          wins: periodStats.wins || 0,
          losses: periodStats.losses || 0,
          draws: periodStats.draws || 0,
          cleanSheets: periodStats.cleanSheets || 0,
          goals: periodStats.goals || 0,
          hatTricks: periodStats.hatTricks || 0,
          ownGoals: periodStats.ownGoals || 0,
        };
      })
      .filter(Boolean);
  }, [players, statsView, hasDetailedStats]);

  const positionRoleByPlayer = useMemo(() => {
    const cfg = config.STATS_LEADERBOARD?.positionVisual;
    if (!cfg?.enabled) return new Map();
    if (!selectedYear || selectedYear === "all-time") return new Map();
    const enabledSeasons = Array.isArray(cfg.seasons) ? cfg.seasons.map(String) : [];
    if (!enabledSeasons.includes(String(selectedYear))) return new Map();

    const seasonNum = Number(selectedYear);
    const useSupabaseMatches = Number.isFinite(seasonNum) && seasonNum >= 2026;
    const staticMatches = getSeasonAttendanceFromStatic(String(selectedYear))?.matches;
    const matches = useSupabaseMatches
      ? (Array.isArray(seasonMatches) ? seasonMatches : [])
      : (Array.isArray(staticMatches) ? staticMatches : []);
    if (!Array.isArray(matches) || matches.length === 0) return new Map();

    /** @type {Map<string, {name:string, buckets: Record<string, number>}>} */
    const countsByPlayer = new Map();
    for (const m of matches) {
      if (!m?.matchPlayed || m?.matchCancelled || m?.isTournament) continue;
      if (statsView !== "overall") {
        const day = getDayBucket(m);
        if (day == null || day !== statsView) continue;
      }

      const att = m?.attendance;
      if (!att || typeof att !== "object") continue;
      for (const teamRows of Object.values(att)) {
        if (!Array.isArray(teamRows)) continue;
        for (const p of teamRows) {
          const playerName = String(p?.name || "").trim();
          if (!playerName || playerName.toLowerCase() === "others") continue;
          const pos = String(p?.position || "").trim().toUpperCase();
          let bucket = null;
          for (const [k, set] of Object.entries(POSITION_BUCKETS)) {
            if (set.has(pos)) {
              bucket = k;
              break;
            }
          }
          if (!bucket) continue;

          const key = playerName.toLowerCase();
          if (!countsByPlayer.has(key)) {
            countsByPlayer.set(key, {
              name: playerName,
              buckets: { DEF: 0, MID: 0, ST: 0 },
            });
          }
          countsByPlayer.get(key).buckets[bucket] += 1;
        }
      }
    }

    const out = new Map();
    for (const [key, meta] of countsByPlayer) {
      const entries = Object.entries(meta.buckets);
      const total = entries.reduce((s, [, c]) => s + c, 0);
      if (total <= 0) continue;
      const max = Math.max(...entries.map(([, c]) => c));
      const tied = entries.filter(([, c]) => c === max).map(([k]) => k);
      const dominant = BUCKET_PRIORITY.find((k) => tied.includes(k)) || tied[0];
      const seg = [];
      let acc = 0;
      const bucketOrder = ["DEF", "MID", "ST"];
      const bucketColors = {
        DEF: "#22c55e",
        MID: "#3b82f6",
        ST: "#ef4444",
      };
      for (const b of bucketOrder) {
        const c = meta.buckets[b] || 0;
        if (c <= 0) continue;
        const start = (acc / total) * 360;
        acc += c;
        const end = (acc / total) * 360;
        seg.push(`${bucketColors[b]} ${start}deg ${end}deg`);
      }
      const fill = seg.length <= 1
        ? bucketColors[dominant]
        : `conic-gradient(${seg.join(", ")})`;
      out.set(key, {
        bucket: dominant,
        fill,
        tooltip: `DEF ${meta.buckets.DEF} (incl GK) · MID ${meta.buckets.MID} · FWD ${meta.buckets.ST}`,
      });
    }
    return out;
  }, [selectedYear, statsView, seasonMatches]);

  const showPositionDotLegend = useMemo(() => {
    const cfg = config.STATS_LEADERBOARD?.positionVisual;
    if (!cfg?.enabled) return false;
    if (!selectedYear || selectedYear === "all-time") return false;
    const enabledSeasons = Array.isArray(cfg.seasons) ? cfg.seasons.map(String) : [];
    return enabledSeasons.includes(String(selectedYear));
  }, [selectedYear]);

  // Add calculated percentages to players
  const playersWithPct = useMemo(() => {
    return transformedPlayers.map(calcPercentages);
  }, [transformedPlayers]);

  // Filter players by search term
  const filteredPlayers = useMemo(() => {
    if (!searchTerm.trim()) return playersWithPct;
    const term = searchTerm.toLowerCase();
    return playersWithPct.filter((player) => {
      // Check name
      if (player.name.toLowerCase().includes(term)) return true;
      
      // Check position (always an array)
      const positions = player.position && Array.isArray(player.position) 
        ? player.position 
        : [];
      return positions.some(pos => pos?.toLowerCase().includes(term));
    });
  }, [playersWithPct, searchTerm]);

  const sortedPlayers = useMemo(() => {
    return [...filteredPlayers].sort((a, b) => {
      const aVal = a[sortKey];
      const bVal = b[sortKey];

      // Handle string comparison (name, position)
      if (typeof aVal === "string") {
        const comparison = aVal.localeCompare(bVal);
        return sortDirection === "asc" ? comparison : -comparison;
      }

      // Handle numeric comparison
      return sortDirection === "asc" ? aVal - bVal : bVal - aVal;
    });
  }, [filteredPlayers, sortKey, sortDirection]);

  // Low matches-played separator. Whether it applies is decided from the season's full player
  // list, so searching never makes it appear or disappear.
  const lowMatchesSeparator = useMemo(
    () => getLowMatchesSeparator(config.STATS_LEADERBOARD, players),
    [players]
  );

  const showLowMatchesSeparator = useMemo(
    () =>
      Boolean(lowMatchesSeparator) &&
      playersWithPct.some((p) => isLowMatchesPlayer(p, lowMatchesSeparator.maxMatchesPlayed)),
    [lowMatchesSeparator, playersWithPct]
  );

  // Each section keeps the sort order above, so sorting never mixes the two sections.
  const { qualifiedPlayers, lowMatchesPlayers } = useMemo(() => {
    if (!lowMatchesSeparator) {
      return { qualifiedPlayers: sortedPlayers, lowMatchesPlayers: [] };
    }
    const { qualified, low } = splitByMatchesPlayed(
      sortedPlayers,
      lowMatchesSeparator.maxMatchesPlayed
    );
    return { qualifiedPlayers: qualified, lowMatchesPlayers: low };
  }, [sortedPlayers, lowMatchesSeparator]);

  // Rank order as shown on screen; also the CSV order.
  const displayedPlayers = useMemo(
    () => [...qualifiedPlayers, ...lowMatchesPlayers],
    [qualifiedPlayers, lowMatchesPlayers]
  );

  // The logged-in member's place in the rows as shown (separator split included), plus whether
  // their row is on screen, so a "You" bar can offer a jump back to it when it is not.
  const tableContainerRef = useRef(null);
  const [myRowVisible, setMyRowVisible] = useState(true);
  const myIndex = useMemo(
    () => (memberName ? displayedPlayers.findIndex((p) => isMemberPlayer(p, memberName)) : -1),
    [displayedPlayers, memberName]
  );
  useEffect(() => {
    if (myIndex < 0) return undefined;
    const row = tableContainerRef.current?.querySelector(".player-row-me");
    if (!row || typeof IntersectionObserver === "undefined") {
      setMyRowVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => setMyRowVisible(entry.isIntersecting));
    observer.observe(row);
    return () => observer.disconnect();
  }, [myIndex, displayedPlayers]);
  const scrollToMyRow = () =>
    tableContainerRef.current
      ?.querySelector(".player-row-me")
      ?.scrollIntoView({ behavior: "smooth", block: "center" });

  const visibleStatKeys = useMemo(() => {
    return new Set(columns.map((c) => c.key));
  }, [columns]);

  // Calculate top 3 values per column (capped at 3 highlights max).
  // While the low matches-played separator is active only players above it compete, so a
  // 2-match player with a 100% win rate or zero losses cannot take a gold/silver/bronze.
  const topValues = useMemo(() => {
    const playersForTopValues = lowMatchesSeparator
      ? playersWithPct.filter((p) => !isLowMatchesPlayer(p, lowMatchesSeparator.maxMatchesPlayed))
      : playersWithPct;

    // Higher is better for these stats
    const higherIsBetter = ["matches", "wins", "draws", "winPct", "cleanSheets", "goals", "hatTricks", "ownGoals"].filter(
      (k) => visibleStatKeys.has(k)
    );
    // Lower is better for these stats
    const lowerIsBetter = ["losses", "lossPct"].filter((k) => visibleStatKeys.has(k));
    
    const tops = {};
    
    // Process "higher is better" stats
    higherIsBetter.forEach((key) => {
      const values = playersForTopValues.map((p) => p[key] ?? 0);
      const uniqueSorted = [...new Set(values)].sort((a, b) => b - a); // descending
      const top3Values = uniqueSorted.slice(0, 3);
      
      let count = 0;
      tops[key] = { first: null, second: null, third: null };
      
      for (let i = 0; i < top3Values.length && count < 3; i++) {
        const val = top3Values[i];
        if (val <= 0) continue;
        
        const playersWithVal = values.filter(v => 
          (key === "winPct") ? Math.round(v) === Math.round(val) : v === val
        ).length;
        
        if (i === 0) {
          tops[key].first = val;
          count += playersWithVal;
        } else if (i === 1 && count < 3) {
          tops[key].second = val;
          count += playersWithVal;
        } else if (i === 2 && count < 3) {
          tops[key].third = val;
          count += playersWithVal;
        }
        
        if (count > 3 && i > 0) {
          if (i === 1) tops[key].second = null;
          if (i === 2) tops[key].third = null;
          break;
        }
      }
    });
    
    // Process "lower is better" stats (losses, lossPct)
    lowerIsBetter.forEach((key) => {
      const defaultVal = key === "lossPct" ? 100 : 999;
      const values = playersForTopValues.map((p) => p[key] ?? defaultVal);
      const uniqueSorted = [...new Set(values)].sort((a, b) => a - b); // ascending (lower is better)
      const top3Values = uniqueSorted.slice(0, 3);
      
      let count = 0;
      tops[key] = { first: null, second: null, third: null };
      
      for (let i = 0; i < top3Values.length && count < 3; i++) {
        const val = top3Values[i];
        
        const playersWithVal = values.filter(v => 
          (key === "lossPct") ? Math.round(v) === Math.round(val) : v === val
        ).length;
        
        if (i === 0) {
          tops[key].first = val;
          count += playersWithVal;
        } else if (i === 1 && count < 3) {
          tops[key].second = val;
          count += playersWithVal;
        } else if (i === 2 && count < 3) {
          tops[key].third = val;
          count += playersWithVal;
        }
        
        if (count > 3 && i > 0) {
          if (i === 1) tops[key].second = null;
          if (i === 2) tops[key].third = null;
          break;
        }
      }
    });
    
    return tops;
  }, [playersWithPct, visibleStatKeys, lowMatchesSeparator]);

  const getSortIndicator = (key) => {
    if (sortKey !== key) return <span className="sort-indicator">⇅</span>;
    return (
      <span className="sort-indicator active">
        {sortDirection === "asc" ? "↑" : "↓"}
      </span>
    );
  };

  // Rank, optional compare checkbox, then the visible stat columns.
  const tableColumnCount = columns.length + 1 + (config.ENABLE_COMPARISON ? 1 : 0);

  // Rows below the separator get no highlights: a value that merely equals a top value
  // above the separator is not a top value for them.
  const renderPlayerRow = (player, index, isLowMatchesRow = false) => (
    <Row
      key={player.id}
      player={player}
      rank={index + 1}
      columns={columns}
      positionRoleByPlayer={positionRoleByPlayer}
      topValues={isLowMatchesRow ? null : topValues}
      showHighlight={config.ENABLE_MAX_HIGHLIGHT}
      showCheckbox={config.ENABLE_COMPARISON}
      showPlayerModal={config.ENABLE_PLAYER_MODAL}
      isSelected={selectedPlayers.some((p) => p.id === player.id)}
      isMe={isMemberPlayer(player, memberName)}
      onSelect={() => handlePlayerSelect(player)}
      onPlayerClick={() => handlePlayerClick(player)}
    />
  );

  // Shuffle ticker messages randomly (once on mount)
  const shuffledMessages = useMemo(() => {
    const shuffled = [...tickerMessages];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }, []);

  return (
    <div className="leaderboard">
      <DataSourceBadge source={leaderboardSource} context="Leaderboard" />
      {/* News Ticker */}
      {config.ENABLE_TICKER && shuffledMessages.length > 0 && (
        <div className="news-ticker">
          <div className="ticker-label">
            <span className="ticker-label-text">EXTRA TIME</span>
          </div>
          <div className="ticker-wrapper">
            <div className="ticker-content">
              {/* First set of messages */}
              {shuffledMessages.map((msg, idx) => (
                <span key={`a-${idx}`} className="ticker-item">
                  <span className="ticker-bullet">▸</span>
                  <span className="ticker-text">{msg}</span>
                </span>
              ))}
              {/* Duplicate for seamless loop */}
              {shuffledMessages.map((msg, idx) => (
                <span key={`b-${idx}`} className="ticker-item">
                  <span className="ticker-bullet">▸</span>
                  <span className="ticker-text">{msg}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="leaderboard-actions">
        {config.ENABLE_SEARCH && (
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
        )}
        <button
          className="download-csv-btn-compact"
          onClick={() => {
            const csvRows = [];
            const headers = ["Rank", ...columns.map((c) => c.csvHeader)];
            csvRows.push(headers.join(","));

            displayedPlayers.forEach((player, index) => {
              const positionStr =
                player.position && Array.isArray(player.position)
                  ? player.position.join("/")
                  : "N/A";
              const winPct =
                player.matches > 0
                  ? ((player.wins / player.matches) * 100).toFixed(1)
                  : "0.0";
              const lossPct =
                player.matches > 0
                  ? ((player.losses / player.matches) * 100).toFixed(1)
                  : "0.0";

              const cells = columns.map((col) => {
                switch (col.key) {
                  case "name":
                    return player.name;
                  case "position":
                    return positionStr;
                  case "winPct":
                    return winPct;
                  case "lossPct":
                    return lossPct;
                  default:
                    return player[col.key] ?? 0;
                }
              });

              csvRows.push([index + 1, ...cells].join(","));
            });

            // Create CSV content
            const csvContent = csvRows.join("\n");
            
            // Create blob and download
            const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
            const link = document.createElement("a");
            const url = URL.createObjectURL(blob);
            const viewSuffix = statsView !== "overall" && hasDetailedStats ? `-${statsView}` : "";
            const fileName = isAllTime 
              ? "leaderboard-all-time.csv"
              : selectedYear 
                ? `leaderboard-${selectedYear}${viewSuffix}.csv`
                : `leaderboard-${new Date().getFullYear()}.csv`;
            link.setAttribute("href", url);
            link.setAttribute("download", fileName);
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

      {/* Stats View Sub-tabs - only show for specific years with detailed stats */}
      {selectedYear && !isAllTime && hasDetailedStats && (
        <div className="stats-view-tabs">
          <button
            className={`stats-view-tab ${statsView === "overall" ? "active" : ""}`}
            onClick={() => setStatsView("overall")}
          >
            📊 Overall
          </button>
          <button
            className={`stats-view-tab ${statsView === "weekday" ? "active" : ""}`}
            onClick={() => setStatsView("weekday")}
          >
            🌙 Weekday
          </button>
          <button
            className={`stats-view-tab ${statsView === "weekend" ? "active" : ""}`}
            onClick={() => setStatsView("weekend")}
          >
            ☀️ Weekend
          </button>
        </div>
      )}

      <div className="table-container" ref={tableContainerRef}>
        <table className="leaderboard-table">
          <thead>
            <tr>
              {config.ENABLE_COMPARISON && <th className="select-col"></th>}
              <th className="rank-col">#</th>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`${col.className} ${col.sortable ? "sortable" : ""} ${sortKey === col.key ? "sorted" : ""} ${col.tooltip ? "has-tooltip" : ""}`}
                  onClick={() => col.sortable && handleSort(col.key)}
                  data-tooltip={col.tooltip}
                >
                  <span className="th-content">
                    {col.label}
                    {col.sortable && getSortIndicator(col.key)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {qualifiedPlayers.map((player, index) => renderPlayerRow(player, index))}
          </tbody>
          {showLowMatchesSeparator && (
            <tbody className="low-matches-section">
              <tr className="low-matches-separator">
                <th scope="rowgroup" colSpan={tableColumnCount}>
                  <span className="low-matches-separator-label">
                    {lowMatchesSeparator.label}
                  </span>
                </th>
              </tr>
              {lowMatchesPlayers.map((player, index) =>
                renderPlayerRow(player, qualifiedPlayers.length + index, true)
              )}
            </tbody>
          )}
        </table>
      </div>

      {myIndex >= 0 && !myRowVisible && (
        <button type="button" className="your-position-bar" onClick={scrollToMyRow}>
          <span className="your-position-rank">You: #{myIndex + 1}</span>
          <span className="your-position-hint">of {displayedPlayers.length} · tap to jump</span>
        </button>
      )}

      <div className="legend">
        {columns
          .filter((c) => c.legend)
          .map((c) => (
            <span key={c.key}>
              <strong>{c.legend.abbr}</strong> {c.legend.text}
            </span>
          ))}
        <span className="legend-divider"></span>
        <span className="legend-highlight">
          <strong className="highlight-gold">1st</strong>
          <strong className="highlight-silver">2nd</strong>
          <strong className="highlight-bronze">3rd</strong>
        </span>
        {showPositionDotLegend ? (
          <>
            <span className="legend-divider"></span>
            <span className="position-dot-legend" aria-label="Position color legend">
              <span className="position-dot-legend-item">
                <span className="position-dot position-dot--st" aria-hidden />
                FWD
              </span>
              <span className="position-dot-legend-item">
                <span className="position-dot position-dot--mid" aria-hidden />
                MID
              </span>
              <span className="position-dot-legend-item">
                <span className="position-dot position-dot--def" aria-hidden />
                DEF/GK
              </span>
            </span>
          </>
        ) : null}
      </div>

      {config.ENABLE_COMPARISON && selectedPlayers.length === config.MAX_COMPARE_PLAYERS && (
        <ComparePanel
          players={selectedPlayers}
          columnVisibility={columnVisibility}
          onClose={clearComparison}
        />
      )}

      {config.ENABLE_PLAYER_MODAL && modalPlayer && (
        <PlayerModal
          player={modalPlayer}
          allSeasonData={allSeasonData}
          isAllTime={isAllTime}
          columnVisibility={columnVisibility}
          hasOwnGoalsData={hasOwnGoals}
          onClose={closeModal}
        />
      )}
    </div>
  );
};
