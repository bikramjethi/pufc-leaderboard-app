import { FIRST_CONTROLLED_SEASON, extendSeasonList, getSeasonControl } from "../../utils/season-control.js";
/**
 * Display metadata for the Admins Corner "Config" editor.
 *
 * Every label/description here should mirror the authoritative comment next to the
 * matching key in `src/leaderboard-config.js`. If you change what a config field does,
 * update the comment there first, then copy the wording into this file.
 */
import { APP_TAB_LABELS } from "../../navigation/app-tab-ids.js";

/** Per-field label + hover-tooltip description, keyed by dotted config path. */
export const FIELD_META = {
  "SUPABASE.enabled": { label: "Use Supabase", description: "Master switch for Supabase integration." },
  "SUPABASE.writeEnabled": { label: "Allow writes", description: "Allow save/update flows to write to Supabase." },
  "SUPABASE.requireAuthForMatchEntry": {
    label: "Require auth for match entry",
    description: "Only signed-in editors/admins can submit match data.",
  },
  "SUPABASE.readModules.weeklyTracker": {
    label: "Weekly Tracker reads",
    description: "Read the weekly match tracker from Supabase instead of the bundled JSON files.",
  },
  "SUPABASE.readModules.attendanceLeaderboard": {
    label: "Attendance reads",
    description: "Read the attendance leaderboard from Supabase instead of the bundled JSON files.",
  },
  "SUPABASE.readModules.statsLeaderboard": {
    label: "Stats leaderboard reads",
    description: "Read the stats leaderboard from Supabase instead of the bundled JSON files.",
  },

  ENABLE_COMPARISON: {
    label: "Enable comparison cards",
    description: "Shows checkboxes on leaderboard rows so players can be selected and compared side by side.",
  },
  ENABLE_SEARCH: {
    label: "Enable search boxes",
    description: "Shows a search box for filtering players by name.",
  },
  ENABLE_MAX_HIGHLIGHT: {
    label: "Enable top-stat highlights",
    description: "Highlights the highest value in each stats column in gold.",
  },
  ENABLE_PLAYER_MODAL: {
    label: "Enable player modal",
    description: "Lets anyone click a player's name to open their detailed profile popup.",
  },
  ENABLE_TICKER: {
    label: "Enable news ticker",
    description: "Shows the scrolling news ticker with witty messages at the top of the app.",
  },

  DEFAULT_SORT_KEY: {
    label: "Default sort column",
    description: "Column the Stats Leaderboard sorts by when it first loads.",
  },
  DEFAULT_SORT_DIR: {
    label: "Default sort direction",
    description: "Sort direction used with Default Sort Column (ascending or descending).",
  },
  MAX_COMPARE_PLAYERS: {
    label: "Max players to compare",
    description: "Maximum number of players that can be selected at once for comparison.",
  },

  "TRACKING.bypassTrackingConfig": {
    label: "Bypass tracking (global default)",
    description:
      "When enabled, tabs include all profiled players unless a per-tab override is explicitly false.",
  },
  "TRACKING.bypassByTab": {
    label: "Per-tab tracking bypass",
    description:
      "Override isTracked filtering per nav tab (?tab= id). When true for a tab, all profiled players appear there.",
  },

  "STATS_LEADERBOARD.enabled": { label: "Enabled", description: "Show/hide the Stats Leaderboard tab." },
  "STATS_LEADERBOARD.seasons": {
    label: "Seasons",
    description: "Seasons offered in the Stats Leaderboard season picker.",
  },
  "STATS_LEADERBOARD.defaultSeason": {
    label: "Default stats season",
    description: "Season shown by default when the Stats Leaderboard tab opens.",
  },
  "STATS_LEADERBOARD.columns.player": { label: "Player name (column)", description: "Player name column." },
  "STATS_LEADERBOARD.columns.position": { label: "Position (column)", description: "Position column (Pos)." },
  "STATS_LEADERBOARD.columns.matchesPlayed": {
    label: "Matches played (column)",
    description: "Matches played column (MP).",
  },
  "STATS_LEADERBOARD.columns.wins": { label: "Wins (column)", description: "Wins column (W)." },
  "STATS_LEADERBOARD.columns.draws": { label: "Draws (column)", description: "Draws column (D)." },
  "STATS_LEADERBOARD.columns.losses": { label: "Losses (column)", description: "Losses column (L)." },
  "STATS_LEADERBOARD.columns.winPercentage": {
    label: "Win % (column)",
    description: "Win percentage column (W%).",
  },
  "STATS_LEADERBOARD.columns.lossPercentage": {
    label: "Loss % (column)",
    description: "Loss percentage column (L%).",
  },
  "STATS_LEADERBOARD.columns.cleanSheets": {
    label: "Clean sheets (column)",
    description: "Clean sheets column (CS).",
  },
  "STATS_LEADERBOARD.columns.goals": { label: "Goals (column)", description: "Goals column (G)." },
  "STATS_LEADERBOARD.columns.hatTricks": { label: "Hat-tricks (column)", description: "Hat-tricks column (HT)." },
  "STATS_LEADERBOARD.columns.ownGoals": {
    label: "Own goals (column)",
    description: "Own goals column (OG). Only shown when the season data includes own-goal numbers.",
  },
  "STATS_LEADERBOARD.positionVisual.enabled": {
    label: "Enabled",
    description: "Turn the filled position-dot visual on or off.",
  },
  "STATS_LEADERBOARD.positionVisual.seasons": {
    label: "Seasons",
    description: "Seasons that use the position-dot visual; other seasons keep static position tags.",
  },
  "STATS_LEADERBOARD.lowMatchesSeparator.enabled": {
    label: "Enabled",
    description: "Show a separator row that lists low matches-played players in their own section.",
  },
  "STATS_LEADERBOARD.lowMatchesSeparator.maxMatchesPlayed": {
    label: "Max matches played (below separator)",
    description:
      "Players with this many matches played, or fewer, are listed below the separator. Inclusive: 10 means 10 or fewer.",
  },
  "STATS_LEADERBOARD.lowMatchesSeparator.minSeasonMatches": {
    label: "Min season matches (to show separator)",
    description:
      "The separator only appears once the season has at least this many matches, measured as the highest matches-played count among players.",
  },

  "ATTENDANCE.enabled": { label: "Enabled", description: "Show/hide the Attendance tab." },
  "ATTENDANCE.LEADERBOARD.enabled": {
    label: "Enabled",
    description: "Show/hide the Attendance Leaderboard sub-tab.",
  },
  "ATTENDANCE.LEADERBOARD.seasons": {
    label: "Seasons",
    description: "Seasons offered in the Attendance Leaderboard season picker.",
  },
  "ATTENDANCE.LEADERBOARD.defaultSeason": {
    label: "Default attendance season",
    description: "Season shown by default when the Attendance Leaderboard sub-tab opens.",
  },
  "ATTENDANCE.TRACKER.enabled": { label: "Enabled", description: "Show/hide the Weekly Tracker sub-tab." },
  "ATTENDANCE.TRACKER.seasons": {
    label: "Seasons",
    description: "Seasons offered in the Weekly Tracker season picker.",
  },
  "ATTENDANCE.TRACKER.defaultSeason": {
    label: "Default tracker season",
    description: "Season shown by default when the Weekly Tracker sub-tab opens.",
  },
  "ATTENDANCE.TRACKER.enableFieldViewModal": {
    label: "Enable field view modal",
    description: "Clicking a match header opens a pitch-view modal of that match's lineup.",
  },

  "INSIGHTS.enabled": { label: "Enabled", description: "Show/hide the Insights tab." },
  "INSIGHTS.seasons": { label: "Seasons", description: "Seasons offered in the Insights season picker." },
  "INSIGHTS.defaultSeason": {
    label: "Default season",
    description: "Season shown by default when the Insights tab opens.",
  },

  "ANNUAL_AWARDS.enabled": { label: "Enabled", description: "Show/hide the Annual Awards tab." },
  "ANNUAL_AWARDS.seasons": {
    label: "Seasons",
    description: "Calendar years offered in the Annual Awards picker.",
  },
  "ANNUAL_AWARDS.defaultSeason": {
    label: "Default year",
    description: "Year shown by default when the Annual Awards tab opens.",
  },

  "SCORING_TRENDS.enabled": { label: "Enabled", description: "Show/hide the Scoring Trends tab." },
  "SCORING_TRENDS.seasons": { label: "Seasons", description: "Seasons offered in the Scoring Trends picker." },
  "SCORING_TRENDS.defaultSeason": {
    label: "Default season",
    description: "Season shown by default when the Scoring Trends tab opens.",
  },
  "SCORING_TRENDS.enableScoringTrends": {
    label: "Enable Scoring Trends sub-tab",
    description: "Show/hide the \"Scoring Trends\" graph sub-tab.",
  },
  "SCORING_TRENDS.enableScorersTrend": {
    label: "Enable Scorers Trend sub-tab",
    description: "Show/hide the \"Scorers Trend\" weekly top-scorers table sub-tab.",
  },
  "SCORING_TRENDS.enableScoringDiffs": {
    label: "Enable Scoring Diffs sub-tab",
    description: "Show/hide the \"Scoring Diffs\" goal-difference sub-tab.",
  },

  "SCORERS_CHART.enabled": { label: "Enabled", description: "Show/hide the Scorers Chart tab." },
  "SCORERS_CHART.dataSeason": {
    label: "Line-chart seasons",
    description:
      "Seasons listed in the Scorers Chart's View menu, plus the all-time bar chart. Each year needs matching data in scorers-chart-data.js.",
  },
  "SCORERS_CHART.leaderboardBarSeasons": {
    label: "Bar-chart (legacy) seasons",
    description:
      "Seasons whose per-match scorer data is incomplete; these render as a bar chart of leaderboard goal totals instead of the weekly line chart.",
  },
  "SCORERS_CHART.topN": { label: "Top N players", description: "How many top scorers are plotted on the chart." },
  "SCORERS_CHART.showRosterAbsence": {
    label: "Show active-weeks tooltip",
    description:
      "Adds each player's cumulative \"active weeks\" count to the line-chart tooltip, for seasons listed in Roster Absence Seasons.",
  },
  "SCORERS_CHART.rosterAbsenceSeasons": {
    label: "Roster absence seasons",
    description: "Seasons trusted to have complete attendance data for the active-weeks tooltip.",
  },
  "SCORERS_CHART.chartViews.seasonWeek": {
    label: "By season week tab",
    description: "Cumulative goals per calendar week.",
  },
  "SCORERS_CHART.chartViews.perMatch": {
    label: "Per match played tab",
    description: "Cumulative goals by player appearance number.",
  },
  "SCORERS_CHART.chartViews.efficiency": {
    label: "Efficiency snapshot tab",
    description: "Scatter of total goals vs matches played for all tracked players with appearances.",
  },
  "SCORERS_CHART.defaultChartView": {
    label: "Default scorers chart tab",
    description: "Opening view for 2025+ line-chart seasons.",
  },

  "OG_LEADERS.enabled": { label: "Enabled", description: "Show/hide the OG Leaders tab." },
  "OG_LEADERS.topN": { label: "Top N players", description: "How many players appear on the OG Leaders list." },

  "H2H.enabled": { label: "Enabled", description: "Show/hide the Head to Head tab." },
  "H2H.seasons": { label: "Seasons", description: "Seasons offered in the Head to Head picker." },
  "H2H.defaultSeason": {
    label: "Default season",
    description: "Season shown by default (\"all\" combines every season).",
  },
  "H2H.requiresBackfill": {
    label: "Requires backfill",
    description: "Require 2024 and 2025 matches to be marked isBackfilled before counting them.",
  },

  "FUN_STATS.enabled": { label: "Enabled", description: "Show/hide the Fun Stats tab." },
  "FUN_STATS.seasons": { label: "Seasons", description: "Seasons offered in the Fun Stats picker." },
  "FUN_STATS.defaultSeason": {
    label: "Default season",
    description: "Season shown by default (\"all\" combines every season).",
  },
  "FUN_STATS.enableColorStats": {
    label: "Enable color win rates",
    description: "Show/hide the Color Win Rates feature.",
  },
  "FUN_STATS.enableDreamTeamDuos": {
    label: "Enable dream-team duos",
    description: "Show/hide the best-performing player pairs feature.",
  },
  "FUN_STATS.enableClutchGoals": {
    label: "Enable clutch goals",
    description: "Show/hide the Clutch Goals feature (top scorers in close games).",
  },
  "FUN_STATS.clutchGoals.enabled": {
    label: "Enabled",
    description: "Turn the Clutch Goals feature on or off (mirrors Enable Clutch Goals above).",
  },
  "FUN_STATS.clutchGoals.label": { label: "Tab label", description: "Tab label shown for Clutch Goals." },
  "FUN_STATS.clutchGoals.seasons": {
    label: "Seasons",
    description: "Seasons offered in the Clutch Goals picker.",
  },
  "FUN_STATS.clutchGoals.defaultSeason": {
    label: "Default season",
    description: "Season shown by default for Clutch Goals.",
  },
  "FUN_STATS.clutchGoals.topN": {
    label: "Top N players",
    description: "How many players appear on the Clutch Goals list.",
  },
  "FUN_STATS.clutchGoals.maxGoalDiff": {
    label: "Max goal difference",
    description: "A game counts as \"close\" when the goal difference is at most this number.",
  },
  "FUN_STATS.enableOutcomeGoals": {
    label: "Enable outcome goals",
    description: "Show/hide the Outcome Goals feature (scorers split by win/loss/draw).",
  },
  "FUN_STATS.outcomeGoalsTabs.wins.enabled": {
    label: "Enabled",
    description: "Show/hide the Winning Goals sub-tab.",
  },
  "FUN_STATS.outcomeGoalsTabs.wins.label": { label: "Tab label", description: "Tab label shown for Winning Goals." },
  "FUN_STATS.outcomeGoalsTabs.wins.seasons": {
    label: "Seasons",
    description: "Seasons offered in the Winning Goals picker.",
  },
  "FUN_STATS.outcomeGoalsTabs.wins.defaultSeason": {
    label: "Default season",
    description: "Season shown by default for Winning Goals.",
  },
  "FUN_STATS.outcomeGoalsTabs.wins.topN": {
    label: "Top N players",
    description: "How many players appear on the Winning Goals list.",
  },
  "FUN_STATS.outcomeGoalsTabs.losses.enabled": {
    label: "Enabled",
    description: "Show/hide the Goals in losing side sub-tab.",
  },
  "FUN_STATS.outcomeGoalsTabs.losses.label": {
    label: "Tab label",
    description: "Tab label shown for Goals in losing side.",
  },
  "FUN_STATS.outcomeGoalsTabs.losses.seasons": {
    label: "Seasons",
    description: "Seasons offered in the Goals in losing side picker.",
  },
  "FUN_STATS.outcomeGoalsTabs.losses.defaultSeason": {
    label: "Default season",
    description: "Season shown by default for Goals in losing side.",
  },
  "FUN_STATS.outcomeGoalsTabs.losses.topN": {
    label: "Top N players",
    description: "How many players appear on the Goals in losing side list.",
  },
  "FUN_STATS.outcomeGoalsTabs.draws.enabled": {
    label: "Enabled",
    description: "Show/hide the Goals in drawn games sub-tab.",
  },
  "FUN_STATS.outcomeGoalsTabs.draws.label": {
    label: "Tab label",
    description: "Tab label shown for Goals in drawn games.",
  },
  "FUN_STATS.outcomeGoalsTabs.draws.seasons": {
    label: "Seasons",
    description: "Seasons offered in the Goals in drawn games picker.",
  },
  "FUN_STATS.outcomeGoalsTabs.draws.defaultSeason": {
    label: "Default season",
    description: "Season shown by default for Goals in drawn games.",
  },
  "FUN_STATS.outcomeGoalsTabs.draws.topN": {
    label: "Top N players",
    description: "How many players appear on the Goals in drawn games list.",
  },
  "FUN_STATS.requiresBackfill.colorStats": {
    label: "Color stats",
    description: "Color Win Rates: scoreline data alone is enough, no backfill required.",
  },
  "FUN_STATS.requiresBackfill.duosWinRate": {
    label: "Duo win rate",
    description: "Duo Win Rate needs complete attendance data to know who played together.",
  },
  "FUN_STATS.requiresBackfill.duosTopScoring": {
    label: "Duo top scoring",
    description: "Duo Top Scoring: scorer info is accurate without backfill.",
  },
  "FUN_STATS.requiresBackfill.duosMostGames": {
    label: "Duo most games",
    description: "Duo Most Games needs complete attendance data to count shared appearances.",
  },

  "MVP_LEADERBOARD.enabled": { label: "Enabled", description: "Show/hide the MVP Leaderboard tab." },
  "MVP_LEADERBOARD.seasons": {
    label: "Seasons",
    description: "Seasons offered in the MVP Leaderboard picker.",
  },
  "MVP_LEADERBOARD.defaultSeason": {
    label: "Default season",
    description: "Season shown by default (\"all\" for All Time, or a specific year).",
  },

  "MATCH_ENTRY.enabled": { label: "Enabled", description: "Show/hide the Match Entry tab (admin tool)." },
  "MATCH_ENTRY.backfillYear": {
    label: "Backfill year cutoff",
    description: "Matches before this year are treated as backfilled/legacy data.",
  },

  "PLAYER_CARDS.enabled": { label: "Enabled", description: "Show/hide the Profile Cards tab." },
  "PLAYER_BADGES.finalSeasons": {
    label: "Finished seasons",
    description: "Seasons that are over. Their badges stop saying \"season in progress\" and rookies become regular joiners.",
  },
  "BADGE_LIBRARY.enabled": { label: "Enabled", description: "Show/hide the Badge Library tab (every badge and how to earn it)." },
  "FIFA_CARDS.enabled": { label: "Enabled", description: "Show/hide the FIFA Cards tab (averaged teammate ratings)." },
  "RATE_TEAMMATES.enabled": { label: "Enabled", description: "Show/hide the Rate Teammates tab (members only)." },
  "FEED.enabled": { label: "Enabled", description: "Show/hide the Feed tab (member threads)." },
  "NOTIFICATIONS.enabled": { label: "Enabled", description: "Show/hide the notification bell for members (tags, replies and reactions in the Feed). Needs the Feed to be on." },
  "RONDO.enabled": { label: "Enabled", description: "Show/hide Rondo, the buddy that suggests pages to visit." },
  "CREATE_LINEUP.enabled": { label: "Enabled", description: "Show/hide the Create Lineup tab (admin tool)." },

  "WEEKLY_TEAMS.enabled": { label: "Enabled", description: "Show/hide the Weekly Teams tab." },
  "WEEKLY_TEAMS.seasons": { label: "Seasons", description: "Seasons offered in the Weekly Teams picker." },
  "WEEKLY_TEAMS.defaultSeason": {
    label: "Default season",
    description: "Season shown by default when the Weekly Teams tab opens.",
  },

  "WHO_PLAYS_WHERE.enabled": { label: "Enabled", description: "Show/hide the Who Plays Where tab." },
  "WHO_PLAYS_WHERE.seasons": {
    label: "Seasons",
    description: "Seasons offered in the Who Plays Where picker.",
  },
  "WHO_PLAYS_WHERE.defaultSeason": {
    label: "Default season",
    description: "Season shown by default when the Who Plays Where tab opens.",
  },

  "DEFENDERS_CORNER.enabled": { label: "Enabled", description: "Show/hide the Defenders Corner tab." },
  "DEFENDERS_CORNER.seasons": { label: "Seasons", description: "Seasons offered for defender stats." },
  "DEFENDERS_CORNER.trackerSeasons": {
    label: "Tracker seasons",
    description: "Seasons with per-match tracker data available for defenders.",
  },
  "DEFENDERS_CORNER.defaultSeason": {
    label: "Default season",
    description: "Season shown by default (\"all\" for All Time).",
  },
  "DEFENDERS_CORNER.minMatches": {
    label: "Minimum matches",
    description: "Minimum matches played before a defender is eligible for the leaderboard.",
  },
  "DEFENDERS_CORNER.defenderPositions": {
    label: "Defender positions",
    description: "Positions counted as a defender for this tab.",
  },

  "HALL_OF_FAME.enabled": { label: "Enabled", description: "Show/hide the Hall of Fame tab." },

  "OUTSTANDING_SCORING.enabled": { label: "Enabled", description: "Show/hide the Outstanding Scoring tab." },
  "OUTSTANDING_SCORING.seasons": {
    label: "Seasons",
    description: "Seasons scanned for big-haul matches.",
  },
  "OUTSTANDING_SCORING.collectFloor": {
    label: "Collect floor",
    description: "Minimum goals in one match to even be scanned, before the slider range is applied.",
  },
  "OUTSTANDING_SCORING.rangeGoalMin": {
    label: "Slider minimum",
    description: "Lowest value on the goals slider.",
  },
  "OUTSTANDING_SCORING.rangeGoalMax": {
    label: "Slider maximum",
    description: "Highest value on the goals slider (shown as \"N+\").",
  },
  "OUTSTANDING_SCORING.defaultRangeMin": {
    label: "Default slider position",
    description: "Slider position shown when the tab first opens.",
  },
  "OUTSTANDING_SCORING.featLabel": {
    label: "Stat pill label",
    description: "Label shown for the stat pill (e.g. \"Big hauls\").",
  },
  "OUTSTANDING_SCORING.onlyBackfilledBeforeYear": {
    label: "Only backfilled before year",
    description:
      "If set, seasons before this year only count matches marked isBackfilled. Leave blank to include every played match.",
  },
};

/** Section (object) label + always-visible intro description, keyed by dotted config path. */
export const SECTION_META = {
  SUPABASE: {
    label: "Supabase Settings",
    description: "Connection behavior, auth requirements and read/write capabilities.",
  },
  TRACKING: {
    label: "Player tracking overrides",
    description: "Control isTracked filtering globally and per shareable nav tab.",
  },
  "SUPABASE.readModules": {
    label: "Supabase Read Modules",
    description: "Choose which modules fetch their read data from Supabase.",
  },
  STATS_LEADERBOARD: {
    label: "Stats Leaderboard",
    description: "Main stats table behavior, season defaults and column visibility.",
  },
  "STATS_LEADERBOARD.columns": {
    label: "Stats Leaderboard Columns",
    description:
      "Per-column visibility on the stats leaderboard table, CSV export, legend and compare panel. Admins can override by adding ?showStats=true to the app URL.",
  },
  "STATS_LEADERBOARD.positionVisual": {
    label: "Position Visual",
    description:
      "Replaces static position tags with a filled role dot, using each player's actual per-match positions for the selected season/scope.",
  },
  "STATS_LEADERBOARD.lowMatchesSeparator": {
    label: "Low Matches Separator",
    description:
      "Lists players with few matches played below a separator row so their skewed stats do not mix with everyone else. Each section is sorted on its own.",
  },
  ATTENDANCE: {
    label: "Attendance",
    description: "Attendance leaderboard and weekly tracker controls.",
  },
  "ATTENDANCE.LEADERBOARD": {
    label: "Attendance Leaderboard",
    description: "Who showed up, broken down by midweek/weekend.",
  },
  "ATTENDANCE.TRACKER": {
    label: "Weekly Tracker",
    description: "Per-match attendance grid, available from 2026 onward.",
  },
  INSIGHTS: {
    label: "Insights",
    description: "Season trivia, highlights, quarterly breakdowns and the Fresh Legs debutant list.",
  },
  ANNUAL_AWARDS: { label: "Annual Awards", description: "Yearly end-of-season awards page." },
  SCORING_TRENDS: { label: "Scoring Trends", description: "Week-by-week scoring graphs and tables." },
  SCORERS_CHART: {
    label: "Scorers Chart",
    description: "Season scope, top-N, line-chart sub-views and roster-absence tooltips.",
  },
  "SCORERS_CHART.chartViews": {
    label: "Scorers Chart Views",
    description: "Enable or disable line-chart tabs (season week, per match, efficiency).",
  },
  OG_LEADERS: {
    label: "OG Leaders",
    description: "Own-goals leaderboard across every season's attendance data.",
  },
  "OG_LEADERS.defaultSeason": {
    label: "Default season",
    description: "Season shown by default (\"all\" for cumulative, or a specific year).",
  },
  H2H: { label: "Head to Head", description: "Head-to-head comparison between any two players." },
  FUN_STATS: {
    label: "Fun Stats",
    description: "Lighter stats: color win rates, clutch goals, outcome goals and player duos.",
  },
  "FUN_STATS.clutchGoals": { label: "Clutch Goals", description: "Settings for the Clutch Goals feature." },
  "FUN_STATS.outcomeGoalsTabs": {
    label: "Outcome Goals Tabs",
    description:
      "One sub-tab per match outcome; goals come from match sheets, win/loss/draw counts come from the leaderboard.",
  },
  "FUN_STATS.outcomeGoalsTabs.wins": {
    label: "Winning Goals",
    description: "Settings for the Winning Goals sub-tab.",
  },
  "FUN_STATS.outcomeGoalsTabs.losses": {
    label: "Goals in losing side",
    description: "Settings for the Goals in losing side sub-tab.",
  },
  "FUN_STATS.outcomeGoalsTabs.draws": {
    label: "Goals in drawn games",
    description: "Settings for the Goals in drawn games sub-tab.",
  },
  "FUN_STATS.requiresBackfill": {
    label: "Requires Backfill",
    description:
      "Which Fun Stats features require 2024/2025 matches to be marked isBackfilled (complete data) before counting them.",
  },
  MVP_LEADERBOARD: {
    label: "MVP Leaderboard",
    description: "Weighted MVP ranking combining goals, position and matches played.",
  },
  MATCH_ENTRY: { label: "Match Entry", description: "Admin tool for entering and editing match results." },
  PLAYER_BADGES: { label: "Player Badges", description: "Which seasons count as finished for badges." },
  BADGE_LIBRARY: { label: "Badge Library", description: "What every badge is for, and each member's progress towards them." },
  FIFA_CARDS: { label: "FIFA Cards", description: "FIFA-style cards: the average of what teammates rated each player." },
  RATE_TEAMMATES: { label: "Rate Teammates", description: "Members rate each other to build the FIFA cards. Members only." },
  PLAYER_CARDS: { label: "Profile Cards", description: "Grid of every player's card with the profile details members filled in." },
  FEED: { label: "Feed", description: "Text-only threads where members chat. Staff moderate inside the tab." },
  NOTIFICATIONS: { label: "Notifications", description: "The bell in the header that tells members when they are tagged, get replies or reactions in the Feed." },
  RONDO: { label: "Rondo", description: "The football buddy that roams the screen with suggestions. Edit its tips in the Rondo tab." },
  CREATE_LINEUP: { label: "Create Lineup", description: "Admin tool for building a match-day lineup." },
  WEEKLY_TEAMS: {
    label: "Weekly Teams",
    description: "Weekly team sheets grouped by match, with goals and clean sheets per player.",
  },
  WHO_PLAYS_WHERE: {
    label: "Who Plays Where",
    description: "Shows each player's mix of on-pitch positions, based on per-match lineups.",
  },
  DEFENDERS_CORNER: {
    label: "Defenders Corner",
    description: "Defender-focused leaderboard: clean sheets, goals and top scorers among GK/CB/LB/RB.",
  },
  HALL_OF_FAME: { label: "Hall of Fame", description: "Retired-number / legacy player showcase." },
  OUTSTANDING_SCORING: {
    label: "Outstanding Scoring",
    description: "Highlights individual matches where a player scored a big haul, across all seasons.",
  },
};

export const ENUM_OPTIONS = {
  DEFAULT_SORT_KEY: ["matches", "wins", "draws", "losses", "goals", "cleanSheets", "hatTricks", "name"],
  DEFAULT_SORT_DIR: ["asc", "desc"],
  "STATS_LEADERBOARD.defaultSeason": ["2024", "2025", "2026", "all-time"],
  "ATTENDANCE.LEADERBOARD.defaultSeason": ["2025", "2026"],
  "ATTENDANCE.TRACKER.defaultSeason": ["2026"],
  "INSIGHTS.defaultSeason": ["2024", "2025", "2026"],
  "SCORING_TRENDS.defaultSeason": ["2024", "2025", "2026"],
  "SCORERS_CHART.defaultChartView": ["season-week", "per-match", "efficiency"],
  "FUN_STATS.defaultSeason": ["all", "2024", "2025", "2026"],
  "MVP_LEADERBOARD.defaultSeason": ["all", "2024", "2025", "2026"],
  "WEEKLY_TEAMS.defaultSeason": ["2024", "2025", "2026"],
  "WHO_PLAYS_WHERE.defaultSeason": ["2026"],
  "OG_LEADERS.defaultSeason": ["all", "2024", "2025", "2026"],
};

// Seasons started from Admins Corner -> Season Control join every "default season" choice list.
Object.keys(ENUM_OPTIONS)
  .filter((key) => key.endsWith(".defaultSeason") && ENUM_OPTIONS[key].includes(String(FIRST_CONTROLLED_SEASON)))
  .forEach((key) => {
    ENUM_OPTIONS[key] = extendSeasonList(ENUM_OPTIONS[key], Object.keys(getSeasonControl().seasons));
  });
export const formatKeyLabel = (key) =>
  String(key)
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());

/** Resolves label + description for a config leaf/section; falls back to a formatted key with no tooltip. */
export const getFieldMeta = (path, key) => {
  const fullPath = [...path, key].join(".");
  if (path[path.length - 1] === "bypassByTab" && APP_TAB_LABELS[key]) {
    return {
      label: APP_TAB_LABELS[key],
      description: `Bypass isTracked for the "${key}" tab.`,
    };
  }
  return FIELD_META[fullPath] || { label: formatKeyLabel(key), description: "" };
};
