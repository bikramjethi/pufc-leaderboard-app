import { useEffect, useMemo, useState } from "react";
import annualAwardsData from "../data/annual-awards-data.json";
import hallOfFameData from "../components/hall-of-fame/hall-of-fame.json";
import { config } from "../leaderboard-config.js";
import { fetchAttendanceLeaderboard, fetchSeasonMatches } from "../services/supabase/data";
import { fetchRaterCounts } from "../services/supabase/ratings";
import { buildEligibleProfileMap } from "../utils/player-position-aggregates.js";
import { collectBadges } from "../utils/player-badges.js";
import { buildStatsBadges } from "../utils/badges/stats-badges.js";
import { buildAwardBadges } from "../utils/badges/award-badges.js";
import { buildMatchBadges } from "../utils/badges/match-badges.js";
import { buildAttendanceBadges } from "../utils/badges/attendance-badges.js";
import { liveSeasonOf } from "../utils/badges/live-season.js";
import { buildRaterBadges } from "../utils/badges/rater-badges.js";
import { buildProfileBadges } from "../utils/badges/profile-badges.js";
import { buildScorerPeriodBadges } from "../utils/badges/scorer-badges.js";
import { useRemoteSeasonResource } from "./useRemoteSeasonResource.js";
import { usePlayerProfiles } from "./usePlayerProfiles.js";
import { useBallonDorAwards } from "./useBallonDorAwards.js";
import { mergeBallonDorAwards } from "../utils/ballon-dor.js";

// The match sheets and attendance files are large, so this hook is only imported by the lazy
// Player Cards and My Profile tabs and stays out of the main bundle.
const matchModules = import.meta.glob("../data/attendance-data/20*.json", { eager: true });
const attendanceBoardModules = import.meta.glob("../data/attendance-data/leaderboard/20*.json", { eager: true });

const byYear = (modules) =>
  Object.fromEntries(
    Object.entries(modules).flatMap(([path, mod]) => {
      const year = path.match(/(\d{4})\.json$/)?.[1];
      return year ? [[year, mod.default ?? mod]] : [];
    })
  );
const staticMatches = byYear(matchModules);
const staticAttendanceBySeason = byYear(attendanceBoardModules);

const MATCH_SEASONS = config.DEFENDERS_CORNER?.trackerSeasons || ["2024", "2025", "2026"];
// Only seasons whose sheets list the full lineup can say who was absent (see SCORERS_CHART).
const LINEUP_SEASONS = config.SCORERS_CHART?.rosterAbsenceSeasons || ["2026"];
const UTILITY_SEASONS = config.WHO_PLAYS_WHERE?.seasons || ["2026"];
const isSeasonRemote = (season) => Boolean(config.SUPABASE?.enabled) && Number(season) >= 2026;
// Same switch as the Attendance tab, so the badges and the tab always read the same source.
const isAttendanceRemote = (season) =>
  isSeasonRemote(season) && config.SUPABASE?.readModules?.attendanceLeaderboard !== false;
const ATTENDANCE_SEASONS = [...new Set([...Object.keys(staticAttendanceBySeason), ...MATCH_SEASONS])].sort();

// Read at render time: the remote config can change these flags after this module loads.
const isRatingEnabled = () => Boolean(config.RATE_TEAMMATES?.enabled) && Boolean(config.SUPABASE?.enabled);

/** Rating counts for the rater badges. Only fetched while rating is switched on; a failure just means no rater badges. */
const useRaterCounts = () => {
  const [counts, setCounts] = useState(null);
  const enabled = isRatingEnabled();
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    fetchRaterCounts()
      .then((rows) => {
        if (!cancelled) setCounts(rows);
      })
      .catch(() => {}); // e.g. rls.sql not re-run yet: the other badges still show
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return enabled ? counts : null;
};

/**
 * Every badge, per player, plus the data behind them (the Badge Library needs it for progress).
 * - seasonDataMap: { "2025": [stats rows], ... } the stats leaderboard for every season
 * - profileRows:   member_profiles rows with player_name, for the profile badges (optional)
 * Season stats badges are ready at once; match-sheet badges join them once 2026 matches have loaded.
 * Returns { badgesByPlayer (Map keyed by normalised name; read it with badgesFor), liveSeason,
 * matchesBySeason, attendanceBySeason, lineupSeasons, raterCounts, rosterNames, ratingEnabled }.
 */
export const usePlayerBadgeData = ({ seasonDataMap, profileRows = null }) => {
  const playerProfiles = usePlayerProfiles();
  const rosterNames = useMemo(() => playerProfiles.map((profile) => profile.name).filter((name) => name && name !== "Others"), [playerProfiles]);
  const liveSeason = liveSeasonOf(config);
  const raterCounts = useRaterCounts();
  // Ballon d'Or votes published as final in Admins Corner: the winner and runner-up get the badge without a file edit.
  const liveBallonDor = useBallonDorAwards();
  const { dataBySeason: remoteMatches, isLoading } = useRemoteSeasonResource({
    seasons: MATCH_SEASONS,
    isSeasonRemote,
    fetcher: fetchSeasonMatches,
  });

  // The attendance leaderboard (Mr. Midweek, Mr. Weekend, Iron Man): the live season comes from the
  // database; the bundled files only stand in for seasons the database has no row for (or when it fails).
  const { dataBySeason: remoteAttendance, isLoading: isAttendanceLoading } = useRemoteSeasonResource({
    seasons: ATTENDANCE_SEASONS,
    isSeasonRemote: isAttendanceRemote,
    fetcher: fetchAttendanceLeaderboard,
  });
  const attendanceBySeason = useMemo(() => ({ ...staticAttendanceBySeason, ...remoteAttendance }), [remoteAttendance]);

  const matchesBySeason = useMemo(() => {
    const bySeason = {};
    MATCH_SEASONS.forEach((season) => {
      const matches = Array.isArray(remoteMatches[season]) ? remoteMatches[season] : staticMatches[season]?.matches;
      if (Array.isArray(matches)) bySeason[season] = matches;
    });
    return bySeason;
  }, [remoteMatches]);

  const badgesByPlayer = useMemo(
    () =>
      collectBadges([
        buildStatsBadges({ seasonDataMap, liveSeason }),
        buildAwardBadges({ awards: mergeBallonDorAwards(annualAwardsData, liveBallonDor), hallOfFame: hallOfFameData }),
        isLoading
          ? []
          : buildMatchBadges({
              matchesBySeason,
              lineupSeasons: LINEUP_SEASONS,
              utilitySeasons: UTILITY_SEASONS,
              eligibleByLower: buildEligibleProfileMap(playerProfiles, "who-plays-where"),
              defenderPositions: config.DEFENDERS_CORNER?.defenderPositions,
              liveSeason,
            }),
        isLoading ? [] : buildScorerPeriodBadges({ matchesBySeason }),
        // Wait for the live numbers rather than briefly awarding badges from the old snapshot.
        isAttendanceLoading ? [] : buildAttendanceBadges({ attendanceBySeason, liveSeason }),
        buildProfileBadges({ profileRows, rosterNames }),
        buildRaterBadges({ counts: raterCounts }),
      ]),
    [seasonDataMap, matchesBySeason, isLoading, attendanceBySeason, isAttendanceLoading, playerProfiles, profileRows, rosterNames, liveSeason, raterCounts, liveBallonDor]
  );

  return {
    badgesByPlayer,
    liveSeason,
    matchesBySeason,
    attendanceBySeason,
    lineupSeasons: LINEUP_SEASONS,
    raterCounts,
    rosterNames,
    ratingEnabled: isRatingEnabled(),
  };
};

/** Just the badges, per player (Map keyed by normalised name; use badgesFor to read it). */
export const usePlayerBadges = (args) => usePlayerBadgeData(args).badgesByPlayer;
