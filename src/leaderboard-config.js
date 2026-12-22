/**
 * Leaderboard Configuration
 * 
 * This file contains constants that control the functionality of the leaderboard.
 * Modify these values to enable/disable features.
 */

import { APP_TAB_IDS } from "./navigation/app-tab-ids.js";

export const config = {
  SUPABASE: {
    enabled: true,
    writeEnabled: true,
    readModules: {
      weeklyTracker: true,
      attendanceLeaderboard: true,
      statsLeaderboard: true,
    },
    requireAuthForMatchEntry: true,
  },

  // Feature Toggles
  ENABLE_COMPARISON: true,      // Show checkboxes and allow player comparison
  ENABLE_SEARCH: true,           // Show search input for filtering players
  ENABLE_MAX_HIGHLIGHT: true,    // Highlight max values in gold
  ENABLE_PLAYER_MODAL: true,     // Click player name to view detailed profile
  ENABLE_TICKER: true,           // Show news ticker with witty messages

  /**
   * Player tracking overrides for stats visibility across the app.
   * Does not change stored per-player isTracked values in the database.
   *
   * Global default: bypassTrackingConfig
   * Per-tab override: bypassByTab[tabId] — when set, wins over the global default for that tab.
   * Tab ids match URL ?tab= values (see src/navigation/app-tab-ids.js).
   */
  TRACKING: {
    /** When true, all tabs use bypass unless a tab entry is explicitly false. */
    bypassTrackingConfig: false,
    bypassByTab: Object.fromEntries(APP_TAB_IDS.map((id) => [id, false])),
  },

  // Default Settings
  DEFAULT_SORT_KEY: "matches",   // Default column to sort by
  DEFAULT_SORT_DIR: "desc",      // Default sort direction ("asc" or "desc")

  // Comparison Settings
  MAX_COMPARE_PLAYERS: 3,        // Maximum players that can be compared

  // Stats Leaderboard Settings (Main leaderboard tab)
  STATS_LEADERBOARD: {
    enabled: true,                      // Show/hide the Stats Leaderboard tab
    seasons: ["2024", "2025", "2026"],  // Available seasons
    defaultSeason: "2026",              // Default season to load
    /**
     * Per-column visibility on the stats leaderboard table, CSV, legend, and compare panel.
     * Set a key to false to hide that column. Omitted keys default to true.
     * `ownGoals` only appears when season data includes own-goals; if false it is always hidden.
     * Override: append `?showStats=true` to the app URL to show all of these columns at once.
     */
    columns: {
      player: true,           // Player name
      position: true,       // Pos
      matchesPlayed: true,  // MP
      wins: false,           // W
      draws: false,          // D
      losses: false,         // L
      winPercentage: false,  // W%
      lossPercentage: false, // L%
      cleanSheets: true,      // CS
      goals: true,          // G
      hatTricks: true,      // HT
      ownGoals: true,      // OG (only when data has the field)
    },
    /**
     * Replace static position tags with a filled role dot in configured seasons, using
     * per-match attendance positions and the current leaderboard scope:
     * - overall tab -> all matches in season
     * - weekday tab -> midweek matches
     * - weekend tab -> weekend matches
     * Fallback for non-listed seasons keeps profile-based static position tags.
     */
    positionVisual: {
      enabled: true,
      seasons: ["2026"],
    },
    /**
     * Splits the stats table into two sections. Players with few matches have skewed
     * stats, so they are listed below a separator row instead of among everyone else.
     * Each section is sorted independently and rank numbers continue across both.
     * - maxMatchesPlayed: players with this many matches played, or fewer, go below the separator
     * - minSeasonMatches: the separator only appears once the season has at least this many
     *   matches (measured as the highest matches-played count among players)
     * While the separator is active, gold/silver/bronze highlights only consider players above it.
     */
    lowMatchesSeparator: {
      enabled: true,
      maxMatchesPlayed: 10,
      minSeasonMatches: 25,
    },
  },

  // Attendance Settings (Attendance tab)
  ATTENDANCE: {
    enabled: true,                      // Show/hide the Attendance tab

    // Attendance Leaderboard sub-tab settings
    LEADERBOARD: {
      enabled: true,                    // Show/hide the Leaderboard sub-tab
      seasons: ["2025", "2026"],        // Available seasons
      defaultSeason: "2026",            // Default season to load
    },

    // Attendance Weekly Tracker settings
    TRACKER: {
      enabled: true,                    // Show/hide the Tracker sub-tab
      seasons: ["2026"],                // Available seasons (per-match data starts from 2026)
      defaultSeason: "2026",            // Default season to load
      enableFieldViewModal: true,      // Show field view modal when clicking match headers
    },
  },

  // Insights Settings
  INSIGHTS: {
    enabled: true,               // Show/hide the Insights tab
    seasons: ["2024", "2025", "2026"],  // Seasons available in the Insights tab
    defaultSeason: "2026",       // Default season shown on Insights tab
  },

  // Annual Awards Settings
  ANNUAL_AWARDS: {
    enabled: false,                     // Show/hide the Annual Awards tab
    seasons: ["2024", "2025", "2026"], // Available calendar years
    defaultSeason: "2026",             // Default year shown in Annual Awards
  },

  // Scoring Trends Settings
  SCORING_TRENDS: {
    enabled: true,               // Show/hide the Scoring Trends tab
    seasons: ["2026", "2025", "2024"],   // Seasons with per-match data available
    defaultSeason: "2026",       // Default season shown on Scoring Trends tab
    enableScoringTrends: true,   // Show/hide the "Scoring Trends" sub-tab (graph view)
    enableScorersTrend: true,   // Show/hide the "Scorers Trend" sub-tab (weekly top scorers table)
    enableScoringDiffs: true,   // Show/hide the "Scoring Diffs" sub-tab (goal differences view)
  },

  // Scorers chart (top-N cumulative goals by week — uses per-match attendance only)
  SCORERS_CHART: {
    enabled: true,
    /**
     * Line chart is one season at a time; list which years appear in the View menu (plus all-time bar).
     * 2025+ include per-match scorer rows in attendance JSON; chart uses only played, non-tournament games.
     * Each year must exist in `src/utils/scorers-chart-data.js` (static JSON import).
     * Default line view is the latest year in this list.
     * Include 2024 here to show it in the menu; it renders as a bar chart (see leaderboardBarSeasons).
     */
    dataSeason: ["2024", "2025", "2026"],
    /**
     * Seasons where attendance scorer rows are incomplete — show a bar chart using
     * `src/data/leaderboard-data/{year}.json` goal totals instead of the weekly line chart.
     */
    leaderboardBarSeasons: ["2024"],
    topN: 10,
    /**
     * When true, the line-chart tooltip includes each player's cumulative "active weeks" count
     * (weeks with at least one attendance appearance on a played league match). Only applies
     * when the selected line season is in rosterAbsenceSeasons (2026-only until older years
     * are fully backfilled).
     */
    showRosterAbsence: false,
    /** Seasons trusted for active-week counts from attendance; add "2025", "2024" after backfill. */
    rosterAbsenceSeasons: ["2026"],
    /**
     * Line-chart sub-views for seasons with per-match attendance (2025+).
     * Disable tabs to hide them; at least one should stay enabled.
     */
    chartViews: {
      seasonWeek: true,
      perMatch: false,
      efficiency: true,
    },
    /** Default tab when opening a line-chart season: "season-week" | "per-match" | "efficiency" */
    defaultChartView: "season-week",
  },

  // OG Leaders (own goals from all attendance season files via glob)
  OG_LEADERS: {
    enabled: true,
    topN: 10,
    defaultSeason: "2026",
  },

  // Head to Head Settings (Standalone Tab)
  H2H: {
    enabled: false,                     // Show/hide the H2H tab
    seasons: ["2024", "2025", "2026"],         // Seasons with per-match data available
    defaultSeason: "all",              // Default: "all" for combined, or specific year
    requiresBackfill: true,            // 2024 and 2025 data must have isBackfilled: true
  },

  // Fun Stats Settings
  FUN_STATS: {
    enabled: true,                     // Show/hide the Fun Stats tab
    seasons: ["2024", "2025", "2026"],         // Seasons with per-match data available (auto-picks up new years)
    defaultSeason: "all",              // Default: "all" for combined, or specific year
    enableColorStats: true,            // Show/hide the Color Win Rates feature

    // Additional Fun Stats Features
    enableDreamTeamDuos: false,         // 🤝 Best performing player pairs
    enableClutchGoals: true,            // 🔥 Top scorers in close games (draw or ≤ max goal diff)
    clutchGoals: {
      enabled: true,
      label: "🔥 Clutch Goals",
      seasons: ["all", "2024", "2025", "2026"],
      defaultSeason: "all",
      topN: 10,
      maxGoalDiff: 2,
    },
    enableOutcomeGoals: true,           // 🏁 Top scorers split by match result context (win/loss/draw)
    /**
     * Outcome-goals tabs:
     * - goals are computed from attendance match sheets (per-match scorer rows)
     * - W/L/D counts are read from leaderboard-data season files
     * Each tab can have its own season menu. Include "all" to enable all-time aggregation.
     * If only one option is present, the selector is hidden for that tab.
     */
    outcomeGoalsTabs: {
      wins: {
        enabled: true,
        label: "🏆 Winning Goals",
        seasons: ["all", "2024", "2025", "2026"],
        defaultSeason: "all",
        topN: 10,
      },
      losses: {
        enabled: false,
        label: "💔 Goals in losing side",
        seasons: ["all", "2024", "2025", "2026"],
        defaultSeason: "all",
        topN: 10,
      },
      draws: {
        enabled: false,
        label: "🤝 Goals in drawn games",
        seasons: ["all", "2024", "2025", "2026"],
        defaultSeason: "all",
        topN: 10,
      },
    },

    // Which features require isBackfilled:true for 2024 and 2025 data
    // true = only include 2024/2025 matches marked as backfilled (complete data required)
    // false = include all 2024/2025 matches (scoreline data is sufficient)
    requiresBackfill: {
      colorStats: false,               // Scoreline data is sufficient for color win rates
      duosWinRate: true,               // Requires complete attendance for team composition
      duosTopScoring: false,           // Scorer info is captured accurately
      duosMostGames: true,             // Requires complete attendance data
    },
  },

  // MVP Leaderboard Settings
  MVP_LEADERBOARD: {
    enabled: false,                     // Show/hide the MVP Leaderboard tab
    seasons: ["2024", "2025", "2026"], // Available seasons for MVP calculation
    defaultSeason: "all",              // Default season ("all" for All Time, or specific year)
  },

  // Match Entry Admin Tool
  MATCH_ENTRY: {
    enabled: true,                     // Show/hide the Match Entry tab (admin tool)
    backfillYear: 2026,                // Years before this are marked as backfilled
  },

  // Create Lineup Admin Tool
  // New member pages. All four are hidden until an admin switches them on (Admins Corner > Config);
  // an admin can still preview them with "Admin view (show all tabs)".
  // Profile Cards tab: a grid of every player's card with the profile details members filled in
  PLAYER_CARDS: {
    enabled: false,                    // Show/hide the Profile Cards tab
  },

  // FIFA Cards tab: FIFA-style cards, the average of what teammates rated each player
  FIFA_CARDS: {
    enabled: false,                    // Show/hide the FIFA Cards tab
  },

  // Player badges (Player Cards and My Profile). A season is "in progress" (its badges are marked
  // provisional) while it is the default stats season; list a season here once it is over so its
  // badges become final. "2026" is final from the end of the year.
  PLAYER_BADGES: {
    finalSeasons: ["2026"],            // Seasons that are finished: their badges are no longer provisional
  },

  // Badge Library tab: every badge, how to earn it, and a signed-in member's progress towards each
  BADGE_LIBRARY: {
    enabled: true,                     // Show/hide the Badge Library tab
  },

  // Rate Teammates tab: members rate each other to build the FIFA cards (members only)
  RATE_TEAMMATES: {
    enabled: false,                    // Show/hide the Rate Teammates tab
  },

  // Feed tab: text-only threads where members chat. Moderation happens inside the tab.
  FEED: {
    enabled: false,                    // Show/hide the Feed tab
  },

  // Notification bell in the header (members only): tags, replies and reactions from the Feed.
  // Needs FEED.enabled as well.
  NOTIFICATIONS: {
    enabled: true,                     // Show/hide the notification bell
  },

  // Rondo, the football buddy that roams the screen and suggests pages to visit. The tips
  // themselves are managed in Admins Corner (Rondo tab).
  RONDO: {
    enabled: true,                     // Show/hide Rondo
  },

  CREATE_LINEUP: {
    enabled: true,                     // Show/hide the Create Lineup tab (admin tool)
  },

  // Full-screen "Tap to start the experience" welcome, shown once per visit. Its tap is also what
  // lets the browser play the background music. Read at page load, so this one is not remote-editable.
  ENTRY_SCREEN: {
    enabled: true,                     // Show/hide the entry screen
  },

  // Background music with a speaker button in the header. Nothing shows or plays until a file
  // exists at `src` (public/audio/ambient.mp3), so it is safe to leave enabled with no audio yet.
  // Browsers only allow sound after the visitor's first tap or click, so it starts then.
  AUDIO: {
    enabled: true,                     // Master switch for the music and the speaker button
    src: "/audio/ambient.mp3",         // File in public/audio. Use a new file name when replacing the track
    volume: 0.3,                       // 0 to 1
    defaultOn: true,                   // First-time visitors hear it; false = they must press the speaker
  },

  // Weekly Teams Settings
  WEEKLY_TEAMS: {
    enabled: true,                     // Show/hide the Weekly Teams tab
    seasons: ["2024", "2025", "2026"],         // Seasons with per-match attendance data
    defaultSeason: "2026",             // Default season to load
  },

  // Who plays where (position mix per player from attendance lineups)
  WHO_PLAYS_WHERE: {
    enabled: true,
    seasons: ["2026"],
    defaultSeason: "2026",
  },

  // Defenders Corner Settings
  DEFENDERS_CORNER: {
    enabled: false,                     // Show/hide the Defenders Corner tab
    seasons: ["2024", "2025", "2026"], // Available seasons for defender stats
    trackerSeasons: ["2024", "2025", "2026"],  // Seasons with per-match tracker data
    defaultSeason: "all",              // Default season ("all" for All Time)
    minMatches: 5,                     // Minimum matches for leaderboard eligibility
    defenderPositions: ["GK", "CB", "LB", "RB"], // Only these 4 positions are considered as defenders
  },

  // Hall of Fame Settings
  HALL_OF_FAME: {
    enabled: true,                      // Show/hide the Hall of Fame tab
  },

  // Outstanding scoring (goal hauls in one match — cumulative across seasons)
  OUTSTANDING_SCORING: {
    enabled: true,
    seasons: ["2024", "2025", "2026"],
    /** Only scan the JSON for games with at least this many goals (match range slider floor) */
    collectFloor: 3,
    /** Single “volume” slider from rangeGoalMin through rangeGoalMax (shown as “{max}+” at the end) */
    rangeGoalMin: 3,
    rangeGoalMax: 9,
    /** Initial slider position (minimum goals; always “N+” upward) */
    defaultRangeMin: 5,
    featLabel: "Big hauls",
    /**
     * If set (e.g. 2026), matches from seasons with year strictly before this
     * require isBackfilled: true (same idea as Fun Stats legacy data).
     * null = include all played matches in listed seasons.
     */
    onlyBackfilledBeforeYear: null,
  },
};

const isPlainObject = (v) => v && typeof v === "object" && !Array.isArray(v);

const deepMerge = (target, source) => {
  if (!isPlainObject(source)) return target;
  Object.entries(source).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      target[key] = [...value];
      return;
    }
    if (isPlainObject(value)) {
      if (!isPlainObject(target[key])) target[key] = {};
      deepMerge(target[key], value);
      return;
    }
    target[key] = value;
  });
  return target;
};

export const applyRemoteConfigOverride = (override) => {
  if (!isPlainObject(override)) return;
  deepMerge(config, override);
};

