import { useEffect, useMemo, useState } from "react";
import { config } from "../../leaderboard-config.js";
import { fetchMemberProfiles } from "../../services/supabase/data";
import { usePlayerBadgeData } from "../../hooks/usePlayerBadges.js";
import { buildBadgeLibrary } from "../../utils/badges/badge-progress.js";
import { findMemberPlayer } from "../../utils/member-match.js";
import { badgesFor } from "../../utils/player-badges.js";
import { PlayerBadges } from "../player-badges/PlayerBadges.jsx";
import "./BadgeLibrary.css";

const Progress = ({ progress }) => (
  <div className="badge-lib__progress">
    <div
      className="badge-lib__bar"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress.ratio * 100)}
      aria-label={progress.label || progress.message}
    >
      <span className={progress.done ? "badge-lib__fill badge-lib__fill--done" : "badge-lib__fill"} style={{ width: `${Math.round(progress.ratio * 100)}%` }} />
    </div>
    <p className="badge-lib__message">
      {progress.label ? <strong>{progress.label}</strong> : null}
      {progress.label ? " · " : ""}
      {progress.message}
    </p>
  </div>
);

const BadgeCard = ({ badge }) => {
  const earned = badge.earned.length > 0;
  return (
    <li className={`badge-lib__card${earned ? " badge-lib__card--earned" : ""}`}>
      <div className="badge-lib__head">
        <span className="badge-lib__medal" aria-hidden="true">
          <span className="badge-lib__icon">{badge.icon}</span>
        </span>
        <h4 className="badge-lib__title">{badge.title}</h4>
        {earned ? <span className="badge-lib__tag">✓ Earned{badge.count ? ` ×${badge.count.total}` : ""}</span> : null}
      </div>
      <p className="badge-lib__how">{badge.howToEarn}</p>
      {earned ? <PlayerBadges badges={badge.earned} /> : null}
      {badge.count ? (
        <p className="badge-lib__count">
          Won <strong>{badge.count.total}</strong> {badge.count.total === 1 ? "time" : "times"}
          {badge.count.bySeason.length > 0 ? `: ${badge.count.bySeason.map((row) => `${row.season} ×${row.count}`).join(" · ")}` : ""}
        </p>
      ) : null}
      {badge.progress ? <Progress progress={badge.progress} /> : null}
      {!badge.progress && badge.note ? <p className="badge-lib__note">{badge.note}</p> : null}
      {!badge.progress && badge.awarded ? <p className="badge-lib__note">Awarded by the group, so there is no counter to track.</p> : null}
    </li>
  );
};

/**
 * The Badge Library: every badge the app hands out, what earns it, and (when a member is signed in)
 * the badges they hold and how close they are to the others. Props: memberName (the signed-in
 * member, or null for a guest), players (this season's player list), seasonDataMap (stats by season).
 */
export const BadgeLibrary = ({ memberName = null, players = [], seasonDataMap = null }) => {
  const [profileRows, setProfileRows] = useState(null);

  useEffect(() => {
    if (!memberName) return undefined;
    let cancelled = false;
    fetchMemberProfiles()
      .then((rows) => {
        if (!cancelled) setProfileRows(rows);
      })
      .catch(() => {}); // the profile badges just show no progress
    return () => {
      cancelled = true;
    };
  }, [memberName]);

  const { badgesByPlayer, liveSeason, attendanceBySeason, matchesBySeason, lineupSeasons, raterCounts, rosterNames, ratingEnabled } =
    usePlayerBadgeData({ seasonDataMap, profileRows });
  const playerName = memberName ? (findMemberPlayer(players, seasonDataMap, memberName)?.name ?? memberName) : null;
  const defaultSeason = Number(config.STATS_LEADERBOARD?.defaultSeason);

  const sections = useMemo(
    () =>
      buildBadgeLibrary({
        playerName,
        earnedBadges: playerName ? badgesFor(badgesByPlayer, playerName) : [],
        seasonDataMap,
        season: liveSeason,
        nextSeason: Number.isFinite(defaultSeason) ? String(defaultSeason + 1) : null,
        attendanceBySeason,
        matchesBySeason,
        lineupSeasons,
        profileRows,
        raterCounts,
        rosterNames,
        ratingEnabled,
      }),
    [playerName, badgesByPlayer, seasonDataMap, liveSeason, attendanceBySeason, matchesBySeason, lineupSeasons, profileRows, raterCounts, rosterNames, ratingEnabled, defaultSeason]
  );

  const all = sections.flatMap((section) => section.badges);
  const earnedCount = all.filter((badge) => badge.earned.length > 0).length;

  return (
    <div className="badge-lib">
      <p className="badge-lib__intro">
        {playerName
          ? `You have earned ${earnedCount} of the ${all.length} badges. Gold ones are yours; pick one you are close to and go and get it.`
          : "Every badge the squad can earn and what it takes. Log in as a member to see your own badges and track your progress."}
      </p>
      {playerName ? (
        <div className="badge-lib__collection" role="progressbar" aria-valuemin={0} aria-valuemax={all.length} aria-valuenow={earnedCount} aria-label="Badges earned">
          <span className="badge-lib__collection-fill" style={{ width: `${all.length ? Math.round((earnedCount / all.length) * 100) : 0}%` }} />
        </div>
      ) : null}
      {sections.map((section) => (
        <section key={section.id} className="badge-lib__section">
          <h3 className="badge-lib__section-title">{section.title}</h3>
          <p className="badge-lib__section-blurb">{section.blurb}</p>
          <ul className="badge-lib__grid">
            {section.badges.map((badge) => (
              <BadgeCard key={badge.type} badge={badge} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};
