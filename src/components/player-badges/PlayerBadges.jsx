import { useState } from "react";
import { BADGE_TYPES, describeBadge } from "../../utils/badges/badge-types.js";
import "./PlayerBadges.css";

/** Chips shown before the rest fold into a "+N more" button. */
const VISIBLE_BADGES = 6;

const BadgeIcon = ({ badge }) =>
  badge.type === "ballonDor" ? (
    <span className="player-badge__ball" aria-hidden="true">⚽</span>
  ) : (
    <span aria-hidden="true">{BADGE_TYPES[badge.type]?.icon}</span>
  );

const Badge = ({ badge }) => {
  const kind = BADGE_TYPES[badge.type];
  if (!kind) return null;
  const description = describeBadge(badge);
  return (
    <li
      className={`player-badge player-badge--${badge.type} player-badge--rank-${badge.rank}${badge.provisional ? " player-badge--live" : ""}`}
      title={description}
      aria-label={description}
    >
      {kind.showRank?.(badge) ? <strong>#{badge.rank}</strong> : null}
      <BadgeIcon badge={badge} />
      <span>
        {kind.label(badge)}
        {badge.season && badge.type !== "hallOfFame" ? ` ${badge.season}` : ""}
      </span>
      {kind.showValue ? <strong>{kind.showValue(badge)}</strong> : null}
    </li>
  );
};

/**
 * Badges earned from real data (see utils/player-badges.js), most notable first. Long lists fold
 * after a few chips. Renders nothing when the player has none.
 */
export const PlayerBadges = ({ badges }) => {
  const [showAll, setShowAll] = useState(false);
  if (!badges?.length) return null;
  const shown = showAll ? badges : badges.slice(0, VISIBLE_BADGES);
  const hidden = badges.length - shown.length;
  return (
    <ul className="player-badges" aria-label="Badges">
      {shown.map((badge) => (
        <Badge key={badge.id} badge={badge} />
      ))}
      {hidden > 0 || showAll ? (
        <li>
          <button type="button" className="player-badge player-badge--more" onClick={() => setShowAll((open) => !open)}>
            {showAll ? "Show less" : `+${hidden} more`}
          </button>
        </li>
      ) : null}
    </ul>
  );
};
