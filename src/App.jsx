import { Select } from "./components/ui/index.js";
import { Suspense, lazy, useState, useEffect, useMemo, useCallback, useRef } from "react";
import { Leaderboard } from "./components/leaderboard";
import { Roster } from "./components/roster";
import {
  Attendance,
  WeeklyTracker,
  WeeklyTeams,
  WhoPlaysWhere,
  Insights,
  ScoringTrends,
  ScorersChart,
  FunStats,
  HeadToHead,
  MVPLeaderboard,
  DefendersCorner,
  CreateLineup,
  AdminsCorner,
  HallOfFame,
  OutstandingScoring,
  OGLeaders,
  AnnualAwards,
  BallonDorVote,
  YearlyAwards,
  BallonDorResults,
  MyProfile,
  Rondo,
  PlayerCards,
  MembersWithLogins,
  FifaCards,
  RateTeammates,
  Feed,
  BadgeLibrary,
} from "./navigation/lazy-tabs.js";
import "./App.css";
import "./components/fun-stats/FunStats.css";
import { config } from "./leaderboard-config.js";
import { isSmallScreen } from "./utils/isSmallScreen.js";
import { aggregateAllTimeStats } from "./utils/leaderboard-calculations.js";
import { leaderboardData, usesSupabaseStatsLeaderboard } from "./utils/get-data.js";
import { fetchStatsLeaderboardSeason } from "./services/supabase/data.js";
import { filterPlayersForStatsLeaderboard } from "./utils/playerTracking.js";
import { usePlayerProfiles } from "./hooks/usePlayerProfiles.js";
import { useAuthRole } from "./hooks/useAuthRole.js";
import { useLoginPrompt } from "./hooks/useLoginPrompt.js";
import { useMemberName } from "./hooks/useMemberName.js";
import { usePersonalization } from "./hooks/usePersonalization.js";
import { useBallonDorTabs } from "./hooks/useBallonDorTabs.js";
import { useYearlyAwardsTab } from "./hooks/useYearlyAwardsTab.js";
import { useYearReview } from "./hooks/useYearReview.js";
import { useVisitTracking } from "./hooks/useVisitTracking.js";
import { useSinceLastVisit } from "./hooks/useSinceLastVisit.js";
import { useTour } from "./hooks/useTour.js";
import { useTodaysCelebration } from "./hooks/useTodaysCelebration.js";
import { LoginModal, WelcomeToast } from "./components/login";
import { MemberContext } from "./context/member-context.js";
import { MemberCard } from "./components/member-card";
import { NotificationBell } from "./components/notifications";
import { AudioToggle } from "./components/audio-toggle";
import { findMemberPlayer } from "./utils/member-match.js";
import { isSupabaseConfigured } from "./lib/supabaseClient";
import { signOut } from "./services/supabase/auth.js";
import { isStaffRole } from "./utils/auth-roles.js";
import { useRemoteSeasonResource } from "./hooks/useRemoteSeasonResource.js";
import { LoadingShell } from "./components/loading-shell/LoadingShell.jsx";
import {
  ADMIN_VIEW_OVERRIDE_EVENT,
  ensureAppTabInUrl,
  getEnabledAppTabIds,
  getNavItems,
  isAdminViewOverrideEnabled,
  resolveAppTabFromLocation,
  setAdminViewOverrideEnabled,
  setAppTabInUrl,
} from "./navigation/app-tabs.js";
import hallOfFameData from "./components/hall-of-fame/hall-of-fame.json";

const YearReview = lazy(() => import("./components/year-review").then((m) => ({ default: m.YearReview })));
const BirthdayBanner = lazy(() => import("./components/birthday/BirthdayBanner.jsx").then((m) => ({ default: m.BirthdayBanner })));
const Tour = lazy(() => import("./components/tour/Tour.jsx").then((m) => ({ default: m.Tour })));

const LEADERBOARD_TRACKING_MODULE = "leaderboard";

// Tabs that only make sense for a signed-in member.
const MEMBER_ONLY_TABS = new Set(["my-profile", "rate-teammates", "ballon-dor-vote"]);
// Hall of Fame members get a player card (with their badge) even without season stats.
const HALL_OF_FAME_NAMES = hallOfFameData.map((member) => member.name);

// Get available years from config, falling back to data keys
const availableYears = config.STATS_LEADERBOARD?.seasons || Object.keys(leaderboardData).sort((a, b) => b - a);

function App() {
  const playerProfiles = usePlayerProfiles();
  const [adminViewOverride, setAdminViewOverride] = useState(() =>
    isAdminViewOverrideEnabled()
  );
  const [activeTab, setActiveTab] = useState(() =>
    resolveAppTabFromLocation(window.location.search, {
      adminOverride: isAdminViewOverrideEnabled(),
    })
  );
  const defaultYear = config.STATS_LEADERBOARD?.defaultSeason || 
    (availableYears.includes("2026") ? "2026" : "all-time");
  const [selectedYear, setSelectedYear] = useState(defaultYear);
  const { dataBySeason: remoteLeaderboardBySeason, isLoading: isLeaderboardLoading } =
    useRemoteSeasonResource({
      seasons: availableYears,
      isSeasonRemote: usesSupabaseStatsLeaderboard,
      fetcher: fetchStatsLeaderboardSeason,
    });
  const seasonDataMap = useMemo(() => {
    const merged = { ...leaderboardData };
    availableYears.forEach((season) => {
      if (remoteLeaderboardBySeason[season]) merged[season] = remoteLeaderboardBySeason[season];
    });
    return merged;
  }, [remoteLeaderboardBySeason]);
  const seasonSourceMap = useMemo(() => {
    const map = {};
    availableYears.forEach((season) => {
      map[season] = remoteLeaderboardBySeason[season] ? "supabase" : "json-fallback";
    });
    return map;
  }, [remoteLeaderboardBySeason]);
  const [players, setPlayers] = useState(() => {
    const season = filterPlayersForStatsLeaderboard(
      leaderboardData[defaultYear] || [],
      playerProfiles,
      LEADERBOARD_TRACKING_MODULE
    );
    return season?.length
      ? season
      : aggregateAllTimeStats(leaderboardData, LEADERBOARD_TRACKING_MODULE);
  });
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem("pufc-theme") || "dark";
  });
  const [isSmall, setIsSmall] = useState(() => isSmallScreen());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    return localStorage.getItem("pufc-sidebar-collapsed") === "true";
  });

  // Admins Corner exists only inside a live staff session. Visitors, members, failed role
  // lookups and the moments while the session is still loading never get the nav entry.
  const { session: authSession, role: authRole, status: authStatus } = useAuthRole();
  const showAdminTools = authStatus === "ready" && isStaffRole(authRole);

  // Login modal: opened from the header button, or by itself 30 seconds after a visitor has
  // been seen signed out (until they close it once, which is remembered).
  const loginPrompt = useLoginPrompt({
    canPrompt: isSupabaseConfigured && authStatus === "signed-out",
  });
  const handleSignOut = () => {
    signOut().catch(() => {});
  };

  // "Hi <name>" in the header for a signed-in member, plus a one-off thank-you toast right after
  // they log in (not when an existing session is restored on page load).
  const memberName = useMemberName(authSession);
  // Visit counts are kept for signed-in members only; guests are never recorded.
  useVisitTracking(authSession?.user?.id ?? null, Boolean(memberName));
  const [welcomePending, setWelcomePending] = useState(false);
  const [welcomeName, setWelcomeName] = useState(null);
  useEffect(() => {
    if (!authSession) setWelcomePending(false);
  }, [authSession]);
  useEffect(() => {
    if (welcomePending && memberName) {
      setWelcomeName(memberName);
      setWelcomePending(false);
    }
  }, [welcomePending, memberName]);
  const [myCardOpen, setMyCardOpen] = useState(false);

  // Year in Review: settings from Admins Corner (on, 2026 unless changed). It is loaded only for a
  // signed-in member while the review is still offered; Rondo then carries a row that opens it, and
  // ?recap=1 in the link opens it directly.
  const personalization = usePersonalization();
  const yearReview = useYearReview({
    enabled: personalization.yearInReview.enabled,
    year: personalization.yearInReview.year,
    memberName,
  });
  const reviewReady = yearReview.status === "ready" && Boolean(yearReview.review?.hasData);
  const [yearReviewOpen, setYearReviewOpen] = useState(false);
  const closeYearReview = useCallback(() => setYearReviewOpen(false), []);
  const recapRequested = useRef(new URLSearchParams(window.location.search).get("recap") === "1");
  useEffect(() => {
    if (recapRequested.current && reviewReady) {
      recapRequested.current = false;
      setYearReviewOpen(true);
    }
  }, [reviewReady]);
  const sinceVisit = useSinceLastVisit({
    userId: authSession?.user?.id ?? null,
    memberName,
    players,
    season: selectedYear === defaultYear ? selectedYear : null,
  });
  const clearWelcome = useCallback(() => setWelcomeName(null), []);
  const handleSignedIn = () => {
    loginPrompt.close();
    setWelcomePending(true);
  };

  // The Ballon d'Or voting tab: an admin switches it on per season (its name too), so it is read from the database.
  const ballonDor = useBallonDorTabs({ isAdmin: authStatus === "ready" && authRole === "admin" });
  const ballonVoteVisible = adminViewOverride || (ballonDor.loaded && ballonDor.tabs.vote.shown);
  const ballonResultsVisible = adminViewOverride || (ballonDor.loaded && ballonDor.tabs.results.shown);
  // The Yearly Awards tab works the same way: an admin switches it on per season, and every year stays reachable from it.
  const yearlyAwards = useYearlyAwardsTab({ isAdmin: authStatus === "ready" && authRole === "admin" });
  const yearlyAwardsVisible = adminViewOverride || (yearlyAwards.loaded && yearlyAwards.tab.shown);

  // A tab only admins can see (a rehearsal before members get it) is marked so nobody mistakes it for live.
  const tabLabel = (tab) => (tab.adminOnly ? `${tab.label} (admins only)` : tab.label);

  // Get nav items
  const navItems = getNavItems({ adminOverride: adminViewOverride })
    .map((group) => ({
      ...group,
      items: group.items
        .filter(
          (item) =>
            (showAdminTools || item.id !== "admins-corner") &&
            (memberName || !MEMBER_ONLY_TABS.has(item.id)) &&
            (item.id !== "ballon-dor-vote" || ballonVoteVisible) &&
            (item.id !== "ballon-dor-results" || ballonResultsVisible) &&
            (item.id !== "yearly-awards" || yearlyAwardsVisible)
        )
        .map((item) =>
          item.id === "yearly-awards"
            ? { ...item, label: tabLabel(yearlyAwards.tab) }
            : item.id === "ballon-dor-vote"
            ? { ...item, label: tabLabel(ballonDor.tabs.vote) }
            : item.id === "ballon-dor-results"
              ? { ...item, label: tabLabel(ballonDor.tabs.results) }
              : item
        ),
    }))
    .filter((group) => group.items.length > 0);

  // Anyone who lands on the admin tab without a staff session (saved link, signed out, member)
  // is moved to the default tab. A deep link is left alone until the session has resolved so a
  // staff reload on that tab is not bounced.
  useEffect(() => {
    if (activeTab === "admins-corner" && authStatus !== "loading" && !showAdminTools) {
      setActiveTab(resolveAppTabFromLocation("", { adminOverride: adminViewOverride }));
    }
  }, [showAdminTools, authStatus, activeTab, adminViewOverride]);

  // My Profile and Rate Teammates need a login: signed-out visitors on those tabs (saved link,
  // sign-out) are moved off them.
  useEffect(() => {
    if (MEMBER_ONLY_TABS.has(activeTab) && authStatus !== "loading" && !authSession) {
      setActiveTab(resolveAppTabFromLocation("", { adminOverride: adminViewOverride }));
    }
  }, [activeTab, authStatus, authSession, adminViewOverride]);

  // A voting tab that has been switched off (saved link, or an admin hid it) moves the visitor to the
  // default tab, but only once the switches have loaded, so a deep link is not bounced while it loads.
  useEffect(() => {
    const hidden =
      (activeTab === "ballon-dor-vote" && !ballonVoteVisible) ||
      (activeTab === "ballon-dor-results" && !ballonResultsVisible) ||
      (activeTab === "yearly-awards" && !yearlyAwardsVisible);
    if (hidden && ballonDor.loaded && yearlyAwards.loaded) {
      setActiveTab(resolveAppTabFromLocation("", { adminOverride: adminViewOverride }));
    }
  }, [activeTab, ballonDor.loaded, yearlyAwards.loaded, ballonVoteVisible, ballonResultsVisible, yearlyAwardsVisible, adminViewOverride]);

  // "Show all tabs" is a staff-only switch: drop it as soon as there is no staff session, so a
  // stale flag cannot reveal hidden tabs to the next person on this browser.
  useEffect(() => {
    if (authStatus !== "loading" && !showAdminTools && isAdminViewOverrideEnabled()) {
      setAdminViewOverrideEnabled(false);
    }
  }, [authStatus, showAdminTools]);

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
      "yearly-awards": "Yearly Awards",
      "ballon-dor-vote": "Ballon d'Or",
      "ballon-dor-results": "Ballon d'Or results",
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
      "player-cards": "Profile Cards",
      "members-with-logins": "Members with logins",
      "fifa-cards": "FIFA Cards, rated by teammates",
      "rate-teammates": "Rate your teammates",
      feed: "Threads from the squad",
      "my-profile": "My Profile",
      "badge-library": "Every badge, and how to earn it",
      "admins-corner": "Admin tools",
      "create-lineup": "Create Lineup",
    };
    return subtitles[activeTab] || "Player Statistics";
  };

  // Keep ?tab= in the URL for shareable deep links (including default leaderboard).
  useEffect(() => {
    ensureAppTabInUrl(activeTab, { adminOverride: adminViewOverride });
  }, [activeTab, adminViewOverride]);

  useEffect(() => {
    const onPopState = () =>
      setActiveTab(
        resolveAppTabFromLocation(window.location.search, {
          adminOverride: isAdminViewOverrideEnabled(),
        })
      );
    const onAdminOverrideChanged = () => {
      const next = isAdminViewOverrideEnabled();
      setAdminViewOverride(next);
      setActiveTab(
        resolveAppTabFromLocation(window.location.search, {
          adminOverride: next,
        })
      );
    };
    window.addEventListener("popstate", onPopState);
    window.addEventListener(ADMIN_VIEW_OVERRIDE_EVENT, onAdminOverrideChanged);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener(ADMIN_VIEW_OVERRIDE_EVENT, onAdminOverrideChanged);
    };
  }, []);

  // Save sidebar state to localStorage
  useEffect(() => {
    localStorage.setItem("pufc-sidebar-collapsed", sidebarCollapsed);
  }, [sidebarCollapsed]);

  useEffect(() => {
    if (selectedYear === "all-time") {
      setPlayers(aggregateAllTimeStats(seasonDataMap, LEADERBOARD_TRACKING_MODULE));
    } else {
      setPlayers(
        filterPlayersForStatsLeaderboard(
          seasonDataMap[selectedYear] || [],
          playerProfiles,
          LEADERBOARD_TRACKING_MODULE
        )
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

  const leaderboardSeasonDataMap = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(seasonDataMap).map(([year, rows]) => [
          year,
          filterPlayersForStatsLeaderboard(rows, playerProfiles, LEADERBOARD_TRACKING_MODULE),
        ])
      ),
    [seasonDataMap, playerProfiles]
  );

  // Player cards show career totals (every season combined), whatever season the leaderboard is on.
  const careerPlayers = useMemo(
    () => aggregateAllTimeStats(seasonDataMap, LEADERBOARD_TRACKING_MODULE),
    [seasonDataMap]
  );

  const hasMemberCard = useMemo(
    () => Boolean(memberName) && Boolean(findMemberPlayer(players, leaderboardSeasonDataMap, memberName)),
    [memberName, players, leaderboardSeasonDataMap]
  );

  // Rondo only suggests pages this visitor can actually open right now.
  const isRondoTabAvailable = (tabId) => {
    if (MEMBER_ONLY_TABS.has(tabId)) return Boolean(memberName);
    if (tabId === "admins-corner") return showAdminTools;
    return getEnabledAppTabIds({ adminOverride: adminViewOverride }).includes(tabId);
  };

  // The guided tour for a signed-in member: starts once on its own (see useTour) and can be replayed
  // from My Profile. It waits while the login modal, a card or the year review is open.
  // On a configured birthday date the whole site celebrates (Admins Corner > Birthdays); open to guests.
  const celebration = useTodaysCelebration();
  const tour = useTour({
    userId: authSession?.user?.id ?? null,
    ready: Boolean(memberName),
    blocked: loginPrompt.isOpen || myCardOpen || Boolean(welcomeName) || yearReviewOpen,
    isTabAvailable: isRondoTabAvailable,
  });
  // Opening a thread from the notification bell: go to the Feed and let it expand and scroll to the thread.
  const [feedFocusThreadId, setFeedFocusThreadId] = useState(null);
  const clearFeedFocus = useCallback(() => setFeedFocusThreadId(null), []);
  const openThreadFromBell = (threadId) => {
    setFeedFocusThreadId(threadId);
    handleNavClick("feed");
  };
  // Opens Create Lineup on a given match: from a "lineup posted" notification or "Edit lineup" on Weekly Teams.
  const [lineupFocusMatchId, setLineupFocusMatchId] = useState(null);
  const openLineup = (matchId) => {
    setLineupFocusMatchId(matchId);
    handleNavClick(isRondoTabAvailable("create-lineup") ? "create-lineup" : "weekly-teams");
  };
  const canEditLineup = (Boolean(memberName) || showAdminTools) && isRondoTabAvailable("create-lineup");
  const showNotificationBell =Boolean(memberName) && Boolean(config.FEED?.enabled) && config.NOTIFICATIONS?.enabled !== false;

  const handleNavClick = (tabId) => {
    if (tabId !== "create-lineup") setLineupFocusMatchId(null); // the next visit opens the next match again
    setActiveTab(tabId);
    setMobileMenuOpen(false);
    setAppTabInUrl(tabId, { replace: true, adminOverride: adminViewOverride });
    
    // Reset to default year when switching to leaderboard
    if (tabId === "leaderboard") {
      const resetYear = config.STATS_LEADERBOARD?.defaultSeason || "2026";
      setSelectedYear(resetYear);
      const season = filterPlayersForStatsLeaderboard(
        seasonDataMap[resetYear] || [],
        playerProfiles,
        LEADERBOARD_TRACKING_MODULE
      );
      setPlayers(
        season.length
          ? season
          : aggregateAllTimeStats(seasonDataMap, LEADERBOARD_TRACKING_MODULE)
      );
    }
  };

  return (
    <MemberContext.Provider value={memberName}>
    <div className={`app ${sidebarCollapsed ? "sidebar-collapsed" : ""}${celebration ? " birthday-day" : ""}`}>
      {celebration ? (
        <Suspense fallback={null}>
          <BirthdayBanner celebration={celebration} />
        </Suspense>
      ) : null}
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
                    <Select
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
                    </Select>
                  </div>
                </div>
              </div>
            )}

            <AudioToggle />

            {isSupabaseConfigured && (authStatus === "signed-out" || authSession) && (
              <div className="header-auth">
                {authSession ? (
                  <>
                    {showNotificationBell ? <NotificationBell onOpenThread={openThreadFromBell} onOpenLineup={openLineup} /> : null}
                    {memberName &&
                      (hasMemberCard ? (
                        <button
                          type="button"
                          className="header-auth-greeting header-auth-greeting--link"
                          data-tour="greeting"
                          onClick={() => setMyCardOpen(true)}
                          title="Open my card"
                        >
                          Hi, {memberName} 👋
                        </button>
                      ) : (
                        <span className="header-auth-greeting">Hi, {memberName} 👋</span>
                      ))}
                    <button type="button" className="header-auth-btn" onClick={handleSignOut} aria-label="Sign out">
                      <span aria-hidden="true">👤</span>
                      <span className="header-auth-label">Sign out</span>
                    </button>
                  </>
                ) : (
                  <button type="button" className="header-auth-btn" onClick={loginPrompt.open} aria-label="Log in">
                    <span aria-hidden="true">👤</span>
                    <span className="header-auth-label">Log in</span>
                  </button>
                )}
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

        <main className="main-content" data-tour="content">
          <Suspense
            fallback={
              <div className="tab-loading" role="status">
                Loading…
              </div>
            }
          >
          {activeTab === "leaderboard" ? (
            isLeaderboardLoading ? (
              <LoadingShell label="Loading leaderboard..." minHeight={420} rows={6} />
            ) : (
              <Leaderboard
                players={players}
                allSeasonData={leaderboardSeasonDataMap}
                isAllTime={selectedYear === "all-time"}
                selectedYear={selectedYear}
                seasonSourceMap={seasonSourceMap}
                memberName={memberName}
              />
            )
          ) : activeTab === "attendance" ? (
            <Attendance />
          ) : activeTab === "weekly-tracker" ? (
            <WeeklyTracker />
          ) : activeTab === "weekly-teams" ? (
            <WeeklyTeams onEditLineup={canEditLineup ? openLineup : null} />
          ) : activeTab === "who-plays-where" ? (
            <WhoPlaysWhere />
          ) : activeTab === "insights" ? (
            <Insights />
        ) : activeTab === "scoring-trends" ? (
          <ScoringTrends />
        ) : activeTab === "scorers-chart" ? (
          <ScorersChart memberName={memberName} />
        ) : activeTab === "fun-stats" ? (
          <FunStats />
        ) : activeTab === "annual-awards" ? (
          <AnnualAwards />
        ) : activeTab === "yearly-awards" ? (
          <YearlyAwards signedIn={Boolean(authSession)} isAdmin={authStatus === "ready" && authRole === "admin"} />
        ) : activeTab === "ballon-dor-vote" ? (
          authSession ? <BallonDorVote onOpenYearlyAwards={yearlyAwardsVisible ? () => handleNavClick("yearly-awards") : undefined} /> : null
        ) : activeTab === "ballon-dor-results" ? (
          <BallonDorResults isAdmin={authStatus === "ready" && authRole === "admin"} />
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
          ) : activeTab === "player-cards" ? (
            <PlayerCards
              players={careerPlayers}
              seasonLabel="all seasons"
              memberName={memberName}
              seasonDataMap={seasonDataMap}
              extraNames={HALL_OF_FAME_NAMES}
              onEditProfile={memberName ? () => handleNavClick("my-profile") : null}
            />
          ) : activeTab === "members-with-logins" ? (
            <MembersWithLogins />
          ) : activeTab === "fifa-cards" ? (
            <FifaCards
              userId={authSession?.user?.id ?? null}
              onRate={memberName && isRondoTabAvailable("rate-teammates") ? () => handleNavClick("rate-teammates") : null}
            />
          ) : activeTab === "rate-teammates" ? (
            authSession ? (
              <RateTeammates userId={authSession.user.id} />
            ) : null
          ) : activeTab === "feed" ? (
            <Feed
              userId={authSession?.user?.id ?? null}
              isStaff={showAdminTools}
              focusThreadId={feedFocusThreadId}
              onFocusHandled={clearFeedFocus}
            />
          ) : activeTab === "my-profile" ? (
            authSession ? <MyProfile userId={authSession.user.id} players={careerPlayers} seasonDataMap={seasonDataMap} onStartTour={tour.start} /> : null
          ) : activeTab === "badge-library" ? (
            <BadgeLibrary memberName={memberName} players={players} seasonDataMap={seasonDataMap} />
          ) : activeTab === "admins-corner" ? (
            <AdminsCorner />
          ) : activeTab === "create-lineup" ? (
            <CreateLineup key={lineupFocusMatchId ?? "next"} memberName={memberName} isStaff={showAdminTools} initialMatchId={lineupFocusMatchId} />
          ) : null}
          </Suspense>
        </main>

        <footer className="footer">
          <p>© {new Date().getFullYear()} PUFC — All rights reserved</p>
        </footer>
      </div>

      {loginPrompt.isOpen && authStatus === "signed-out" && (
        <LoginModal onDismiss={loginPrompt.dismiss} onSignedIn={handleSignedIn} />
      )}
      {myCardOpen && memberName && (
        <MemberCard
          memberName={memberName}
          players={players}
          allSeasonData={leaderboardSeasonDataMap}
          isAllTime={selectedYear === "all-time"}
          selectedYear={selectedYear}
          sinceVisit={sinceVisit}
          onClose={() => setMyCardOpen(false)}
        />
      )}
      {welcomeName && <WelcomeToast name={welcomeName} onDone={clearWelcome} />}
      {yearReviewOpen && reviewReady && (
        <Suspense fallback={null}>
          <YearReview review={yearReview.review} onClose={closeYearReview} />
        </Suspense>
      )}
      {tour.active ? (
        <Suspense fallback={null}>
          <Tour
            step={tour.step}
            index={tour.index}
            total={tour.total}
            onNext={tour.next}
            onSkipTour={tour.skipTour}
            onNavigate={handleNavClick}
          />
        </Suspense>
      ) : null}
      <Suspense fallback={null}>
        <Rondo
          memberName={memberName}
          userId={authSession?.user?.id ?? null}
          players={players}
          activeTab={activeTab}
          isTabAvailable={isRondoTabAvailable}
          onNavigate={handleNavClick}
          onToggleTheme={toggleTheme}
          paused={loginPrompt.isOpen || myCardOpen || Boolean(welcomeName) || yearReviewOpen || tour.active}
          celebration={celebration}
          yearReview={reviewReady ? { year: yearReview.review.year, onOpen: () => setYearReviewOpen(true) } : null}
        />
      </Suspense>
    </div>
    </MemberContext.Provider>
  );
}

export default App;
