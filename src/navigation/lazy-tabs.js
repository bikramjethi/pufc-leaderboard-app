import { lazy } from "react";

/**
 * Tabs loaded on demand so the first visit only downloads what it actually shows.
 * Leaderboard and Roster stay eager in App.jsx: Leaderboard is the landing tab and
 * Roster is shared by four tabs.
 *
 * Components in this codebase are named exports, so adapt them to React.lazy's
 * default-export contract in one place.
 */
const lazyNamed = (load, name) =>
  lazy(() => load().then((module) => ({ default: module[name] })));

export const Attendance = lazyNamed(() => import("../components/attendance"), "Attendance");
export const WeeklyTracker = lazyNamed(() => import("../components/weekly-tracker"), "WeeklyTracker");
export const WeeklyTeams = lazyNamed(() => import("../components/weekly-teams"), "WeeklyTeams");
export const WhoPlaysWhere = lazyNamed(
  () => import("../components/who-plays-where/WhoPlaysWhere"),
  "WhoPlaysWhere"
);
export const PlayerCards = lazyNamed(() => import("../components/player-cards"), "PlayerCards");
export const MembersWithLogins = lazyNamed(() => import("../components/members-with-logins"), "MembersWithLogins");
export const FifaCards = lazyNamed(() => import("../components/fifa"), "FifaCards");
export const RateTeammates = lazyNamed(() => import("../components/fifa"), "RateTeammates");
export const Feed = lazyNamed(() => import("../components/feed"), "Feed");
export const Rondo =lazyNamed(() => import("../components/rondo"), "Rondo");
export const MyProfile = lazyNamed(() => import("../components/my-profile"), "MyProfile");
export const BadgeLibrary = lazyNamed(() => import("../components/badge-library"), "BadgeLibrary");
export const Insights = lazyNamed(() => import("../components/insights"), "Insights");
export const ScoringTrends = lazyNamed(() => import("../components/scoring-trends"), "ScoringTrends");
export const ScorersChart = lazyNamed(() => import("../components/scorers-chart"), "ScorersChart");
export const FunStats = lazyNamed(() => import("../components/fun-stats"), "FunStats");
export const HeadToHead = lazyNamed(() => import("../components/head-to-head"), "HeadToHead");
export const MVPLeaderboard = lazyNamed(() => import("../components/mvp-leaderboard"), "MVPLeaderboard");
export const DefendersCorner = lazyNamed(() => import("../components/defenders-corner"), "DefendersCorner");
export const CreateLineup = lazyNamed(() => import("../components/create-lineup"), "CreateLineup");
export const AdminsCorner = lazyNamed(() => import("../components/admins-corner"), "AdminsCorner");
export const HallOfFame = lazyNamed(() => import("../components/hall-of-fame"), "HallOfFame");
export const OutstandingScoring = lazyNamed(
  () => import("../components/outstanding-scoring"),
  "OutstandingScoring"
);
export const OGLeaders = lazyNamed(() => import("../components/og-leaders/OGLeaders"), "OGLeaders");
export const AnnualAwards = lazyNamed(() => import("../components/annual-awards"), "AnnualAwards");
export const YearlyAwards = lazyNamed(() => import("../components/yearly-awards"), "YearlyAwards");
export const BallonDorVote = lazyNamed(() => import("../components/ballon-dor"), "BallonDorVote");
export const BallonDorResults = lazyNamed(() => import("../components/ballon-dor"), "BallonDorResults");
