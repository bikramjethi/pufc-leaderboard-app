import { useState, useEffect, useMemo } from "react";
import { Leaderboard } from "./components/leaderboard";
import { Attendance } from "./components/attendance";
import { WeeklyTracker } from "./components/weekly-tracker";
import { Roster } from "./components/roster";
import { Insights } from "./components/insights";
import { ScoringTrends } from "./components/scoring-trends";
import { ScorersChart } from "./components/scorers-chart";
import { FunStats } from "./components/fun-stats";
import { HeadToHead } from "./components/head-to-head";
import { MVPLeaderboard } from "./components/mvp-leaderboard";
import { DefendersCorner } from "./components/defenders-corner";
import { CreateLineup } from "./components/create-lineup";
import { AdminsCorner } from "./components/admins-corner";
import { WeeklyTeams } from "./components/weekly-teams";
import { WhoPlaysWhere } from "./components/who-plays-where/WhoPlaysWhere";
import { HallOfFame } from "./components/hall-of-fame";
import { OutstandingScoring } from "./components/outstanding-scoring";
import { OGLeaders } from "./components/og-leaders/OGLeaders";
import { AnnualAwards } from "./components/annual-awards";
import "./App.css";
import "./components/fun-stats/FunStats.css";
import { config } from "./leaderboard-config.js";
import { isSmallScreen } from "./utils/isSmallScreen.js";
import { aggregateAllTimeStats } from "./utils/leaderboard-calculations.js";
import { getLeaderboardSeasonWithSource, leaderboardData } from "./utils/get-data.js";
import { filterLeaderboardDataByTracked, filterPlayersForStatsLeaderboard } from "./utils/playerTracking.js";
import { usePlayerProfiles } from "./hooks/usePlayerProfiles.js";
const isAdminsCornerEnabled = Boolean(config.MATCH_ENTRY?.enabled);

// Get available years from config, falling back to data keys
const availableYears = config.STATS_LEADERBOARD?.seasons || Object.keys(leaderboardData).sort((a, b) => b - a);

// Navigation configuration - easy to add new tabs!
const getNavItems = () => [
  {
    group: "Stats",
    items: [
      { id: "leaderboard", label: "Leaderboard", icon: "📊", enabled: true },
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
      { id: "admins-corner", label: "Admins Corner", icon: "🛠️", enabled: isAdminsCornerEnabled },
    ],
  },
  {
    group: "Tools",
    items: [
      { id: "create-lineup", label: "Create Lineup", icon: "⚽", enabled: config.CREATE_LINEUP?.enabled },
    ],
  },
];

function App() {
  const playerProfiles = usePlayerProfiles();
  const staticStatsLeaderboardBySeason = useMemo(
    () => filterLeaderboardDataByTracked(leaderboardData, playerProfiles),
    [playerProfiles]
  );
  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("tab");
    if (!requested) return "leaderboard";

    const enabledTabs = new Set(
      getNavItems()
        .flatMap((group) => group.items)
        .filter((item) => item.enabled)
        .map((item) => item.id)
    );
    const normalizedRequested =
      requested === "match-entry"
        ? "admins-corner"
        : requested;
    return enabledTabs.has(normalizedRequested) ? normalizedRequested : "leaderboard";
  });
  const defaultYear = config.STATS_LEADERBOARD?.defaultSeason || 
    (availableYears.includes("2026") ? "2026" : "all-time");
  const [selectedYear, setSelectedYear] = useState(defaultYear);
  const [seasonDataMap, setSeasonDataMap] = useState(staticStatsLeaderboardBySeason);
  const [seasonSourceMap, setSeasonSourceMap] = useState({});
  const [players, setPlayers] = useState(() => {
    const season = staticStatsLeaderboardBySeason[defaultYear];
    return season?.length ? season : aggregateAllTimeStats();
  });
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem("pufc-theme") || "dark";
  });
  const [isSmall, setIsSmall] = useState(() => isSmallScreen());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    return localStorage.getItem("pufc-sidebar-collapsed") === "true";
  });

  // Get nav items
  const navItems = getNavItems();

  // Get subtitle based on active tab
  const getSubtitle = () => {
    const subtitles = {
      "leaderboard": selectedYear === "all-time" ? "All-Time Career Stats" : "Player Statistics",
      "attendance": "Attendance Leaderboard",
      "weekly-tracker": "Weekly Tracker",
      "weekly-teams": "Weekly Teams",
      "who-plays-where": "Who plays where ?",
      "insights": "Season Insights",
      "scoring-trends": "Scoring Trends",
      "scorers-chart": "Scorers chart",
      "fun-stats": "Fun Stats",
      "annual-awards": "Annual Awards",
      "h2h": "Head to Head Comparison",
      "mvp-leaderboard": "MVP Leaderboard",
      "defenders-corner": "Defenders Corner",
      "hall-of-fame": "Hall of Fame",
      "outstanding-scoring": "Outstanding scoring performances",
      "og-leaders": "Cumulative own goals · all seasons",
      "midweek-roster": "Midweek Roster",
      "weekend-roster": "Weekend Roster",
      "inactive-players": "Inactive Players",
      "onloan-roster": "On Loan Players",
      "admins-corner": "Admin tools",
      "create-lineup": "Create Lineup",
    };
    return subtitles[activeTab] || "Player Statistics";
  };

  // Save sidebar state to localStorage
  useEffect(() => {
    localStorage.setItem("pufc-sidebar-collapsed", sidebarCollapsed);
  }, [sidebarCollapsed]);

  useEffect(() => {
    if (!(config.SUPABASE?.enabled && config.SUPABASE?.readModules?.statsLeaderboard)) return;
    const seasons = config.STATS_LEADERBOARD?.seasons || Object.keys(leaderboardData);
    Promise.all(seasons.map((season) => getLeaderboardSeasonWithSource(String(season))))
      .then((rowsWithSource) => {
        const fromDb = {};
        const sourceMap = {};
        seasons.forEach((season, idx) => {
          const seasonKey = String(season);
          fromDb[seasonKey] = filterPlayersForStatsLeaderboard(rowsWithSource[idx]?.data || [], playerProfiles);
          sourceMap[seasonKey] = rowsWithSource[idx]?.source || "json-fallback";
        });
        setSeasonDataMap(fromDb);
        setSeasonSourceMap(sourceMap);
      })
      .catch(() => {
        setSeasonDataMap(staticStatsLeaderboardBySeason);
        const fallbackMap = {};
        seasons.forEach((season) => {
          fallbackMap[String(season)] = "json-fallback";
        });
        setSeasonSourceMap(fallbackMap);
      });
  }, [playerProfiles]);

  useEffect(() => {
    if (selectedYear === "all-time") {
      setPlayers(aggregateAllTimeStats(seasonDataMap));
    } else {
      setPlayers(
        filterPlayersForStatsLeaderboard(seasonDataMap[selectedYear] || [], playerProfiles)
      );
    }
  }, [selectedYear, seasonDataMap, playerProfiles]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("pufc-theme", theme);
  }, [theme]);

  useEffect(() => {
    const handleResize = () => {
      setIsSmall(isSmallScreen());
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const handleNavClick = (tabId) => {
    setActiveTab(tabId);
    setMobileMenuOpen(false);
    const url = new URL(window.location.href);
    if (tabId === "leaderboard") {
      url.searchParams.delete("tab");
    } else {
      url.searchParams.set("tab", tabId);
    }
    window.history.replaceState({}, "", url.toString());
    
    // Reset to default year when switching to leaderboard
    if (tabId === "leaderboard") {
      const resetYear = config.STATS_LEADERBOARD?.defaultSeason || "2026";
      setSelectedYear(resetYear);
      const season = filterPlayersForStatsLeaderboard(
        seasonDataMap[resetYear] || [],
        playerProfiles
      );
      setPlayers(season.length ? season : aggregateAllTimeStats(seasonDataMap));
    }
  };

  return (
    <div className={`app ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
      {/* Sidebar Navigation - Desktop */}
      <aside className={`sidebar ${sidebarCollapsed ? "collapsed" : ""}`}>
        <div className="sidebar-header">
          <div className="sidebar-brand">
            <span className="brand-icon">⚽</span>
            {!sidebarCollapsed && <span className="brand-text">PUFC</span>}
          </div>
          <button
            className="sidebar-toggle"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {sidebarCollapsed ? "→" : "←"}
          </button>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((group) => {
            const enabledItems = group.items.filter(item => item.enabled);
            if (enabledItems.length === 0) return null;
            
            return (
              <div key={group.group} className="nav-group">
                {!sidebarCollapsed && (
                  <span className="nav-group-label">{group.group}</span>
                )}
                <ul className="nav-items">
                  {enabledItems.map((item) => (
                    <li key={item.id}>
                      <button
                        className={`nav-item ${activeTab === item.id ? "active" : ""}`}
                        onClick={() => handleNavClick(item.id)}
                        title={sidebarCollapsed ? item.label : undefined}
                      >
                        <span className="nav-icon">{item.icon}</span>
                        {!sidebarCollapsed && (
                          <span className="nav-label">{item.label}</span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            className="theme-toggle-sidebar"
            onClick={toggleTheme}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            <span className="nav-icon">{theme === "dark" ? "☀️" : "🌙"}</span>
            {!sidebarCollapsed && (
              <span className="nav-label">{theme === "dark" ? "Light Mode" : "Dark Mode"}</span>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="main-wrapper">
        {/* Floating Expand Button - Desktop only, when sidebar is collapsed */}
        {sidebarCollapsed && !isSmall && (
          <button
            className="sidebar-expand-btn"
            onClick={() => setSidebarCollapsed(false)}
            aria-label="Expand sidebar"
            title="Expand sidebar"
          >
            <span className="expand-icon">☰</span>
          </button>
        )}

        <header className="header">
          <div className="header-content">
            {/* Mobile Hamburger */}
            <button
              className="hamburger-btn"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle menu"
            >
              <span className={`hamburger-icon ${mobileMenuOpen ? "open" : ""}`}>
                <span></span>
                <span></span>
                <span></span>
              </span>
            </button>

            <div className="header-text">
              <h1 className="title">PUFC Leaderboard</h1>
              <p className="subtitle">{getSubtitle()}</p>
            </div>

            {/* Theme toggle for mobile */}
            <button
              className="theme-toggle mobile-only"
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
              {theme === "dark" ? "☀️" : "🌙"}
            </button>

            {/* Season selector for leaderboard */}
            {activeTab === "leaderboard" && (
              <div className="controls">
                <div className="year-selector">
                  <label htmlFor="year-select">Season</label>
                  <div className="select-wrapper">
                    <select
                      id="year-select"
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(e.target.value)}
                    >
                      {availableYears.map((year) => (
                        <option key={year} value={year}>
                          {year}
                        </option>
                      ))}
                      <option value="all-time">All-Time</option>
                    </select>
                    <span className="select-arrow">▼</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Mobile Navigation Menu */}
        {mobileMenuOpen && (
          <>
            <div className="mobile-menu-overlay" onClick={() => setMobileMenuOpen(false)} />
            <div className="mobile-menu">
              {navItems.map((group) => {
                const enabledItems = group.items.filter(item => item.enabled);
                if (enabledItems.length === 0) return null;
                
                return (
                  <div key={group.group} className="mobile-nav-group">
                    <span className="mobile-nav-group-label">{group.group}</span>
                    {enabledItems.map((item) => (
                      <button
                        key={item.id}
                        className={`mobile-nav-item ${activeTab === item.id ? "active" : ""}`}
                        onClick={() => handleNavClick(item.id)}
                      >
                        <span className="nav-icon">{item.icon}</span>
                        <span className="nav-label">{item.label}</span>
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          </>
        )}

        <main className="main-content">
          {activeTab === "leaderboard" ? (
            <Leaderboard
              players={players}
              allSeasonData={seasonDataMap}
              isAllTime={selectedYear === "all-time"}
              selectedYear={selectedYear}
              seasonSourceMap={seasonSourceMap}
            />
          ) : activeTab === "attendance" ? (
            <Attendance />
          ) : activeTab === "weekly-tracker" ? (
            <WeeklyTracker />
          ) : activeTab === "weekly-teams" ? (
            <WeeklyTeams />
          ) : activeTab === "who-plays-where" ? (
            <WhoPlaysWhere />
          ) : activeTab === "insights" ? (
            <Insights />
        ) : activeTab === "scoring-trends" ? (
          <ScoringTrends />
        ) : activeTab === "scorers-chart" ? (
          <ScorersChart />
        ) : activeTab === "fun-stats" ? (
          <FunStats />
        ) : activeTab === "annual-awards" ? (
          <AnnualAwards />
        ) : activeTab === "h2h" ? (
          <HeadToHead />
        ) : activeTab === "mvp-leaderboard" ? (
          <MVPLeaderboard />
        ) : activeTab === "defenders-corner" ? (
          <DefendersCorner />
        ) : activeTab === "hall-of-fame" ? (
          <HallOfFame />
        ) : activeTab === "outstanding-scoring" ? (
          <OutstandingScoring />
        ) : activeTab === "og-leaders" ? (
          <OGLeaders />
        ) : activeTab === "midweek-roster" ? (
            <Roster type="midweek" />
          ) : activeTab === "weekend-roster" ? (
            <Roster type="weekend" />
          ) : activeTab === "inactive-players" ? (
            <Roster type="inactive" />
          ) : activeTab === "onloan-roster" ? (
            <Roster type="onloan" />
          ) : activeTab === "admins-corner" ? (
            <AdminsCorner />
          ) : activeTab === "create-lineup" ? (
            <CreateLineup />
          ) : null}
        </main>

        <footer className="footer">
          <p>© {new Date().getFullYear()} PUFC — All rights reserved</p>
        </footer>
      </div>
    </div>
  );
}

export default App;
