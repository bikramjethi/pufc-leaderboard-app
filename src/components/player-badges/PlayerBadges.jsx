import { describeBadge } from "../../utils/player-badges.js";
import "./PlayerBadges.css";

const LABELS = {
  hallOfFame: "Hall of Fame",
  ballonDor: "Ballon d'Or",
  topScorer: "Top scorer",
  attendance: "Attendance",
  hatTricks: "Hat-tricks",
};

const ICONS = { hallOfFame: "🏛️", topScorer: "👟", attendance: "📅", hatTricks: "🎩" };

const BadgeIcon = ({ type }) =>
  type === "ballonDor" ? (
    <span className="player-badge__ball" aria-hidden="true">⚽</span>
  ) : (
    <span aria-hidden="true">{ICONS[type]}</span>
  );

/**
 * Badges earned from real stats (see utils/player-badges.js): Ballon d'Or, season top scorer and
 * attendance podium. Renders nothing when the player has none.
 */
export const PlayerBadges = ({ badges }) => {
  if (!badges?.length) return null;
  return (
    <ul className="player-badges" aria-label="Badges">
      {badges.map((badge) => (
        <li
          key={badge.id}
          className={`player-badge player-badge--${badge.type} player-badge--rank-${badge.rank}${badge.provisional ? " player-badge--live" : ""}`}
          title={describeBadge(badge)}
          aria-label={describeBadge(badge)}
        >
          {badge.type === "attendance" ? <strong>#{badge.rank}</strong> : null}
          <BadgeIcon type={badge.type} />
          <span>
            {LABELS[badge.type]}
            {badge.season ? ` ${badge.season}` : ""}
          </span>
          {badge.type === "hatTricks" ? <strong>×{badge.value}</strong> : null}
        </li>
      ))}
    </ul>
  );
};
