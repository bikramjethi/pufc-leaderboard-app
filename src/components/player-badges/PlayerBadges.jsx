import { useState } from "react";
import { BADGE_TYPES, describeBadge } from "../../utils/badges/badge-types.js";
import { BadgeWinsModal } from "./BadgeWinsModal.jsx";
import "./PlayerBadges.css";

/** Chips shown before the rest fold into a "+N more" button. */
const VISIBLE_BADGES = 6;

const BadgeIcon = ({ badge }) =>
  badge.type === "ballonDor" ? (
    <span className="player-badge__ball" aria-hidden="true">⚽</span>
  ) : (
    <span aria-hidden="true">{BADGE_TYPES[badge.type]?.icon}</span>
  );

// Count badges (month / week / match day) open the list of what they were won for.
const isClickable = (badge) => Boolean(BADGE_TYPES[badge.type]) && badge.wins?.length > 0;

const Badge = ({ badge }) => {
  const [open, setOpen] = useState(false);
  const kind = BADGE_TYPES[badge.type];
  if (!kind) return null;
  const description = describeBadge(badge);
  const clickable = isClickable(badge);
  const content = (
    <>
      {kind.showRank?.(badge) ? <strong>#{badge.rank}</strong> : null}
      <BadgeIcon badge={badge} />
      <span>
        {kind.label(badge)}
        {badge.season && badge.type !== "hallOfFame" ? ` ${badge.season}` : ""}
      </span>
      {kind.showValue ? <strong>{kind.showValue(badge)}</strong> : null}
      {clickable ? <span className="player-badge__chevron" aria-hidden="true">›</span> : null}
    </>
  );
  return (
    <li
      className={`player-badge player-badge--${badge.type} player-badge--rank-${badge.rank}${kind.className ? ` ${kind.className(badge)}` : ""}${badge.provisional ? " player-badge--live" : ""}${clickable ? " player-badge--clickable" : ""}`}
      title={description}
      aria-label={clickable ? undefined : description}
    >
      {clickable ? (
        <button type="button" className="player-badge__button" aria-haspopup="dialog" aria-label={`${description}. Show the list.`} onClick={() => setOpen(true)}>
          {content}
        </button>
      ) : (
        content
      )}
      {open ? <BadgeWinsModal badge={badge} onClose={() => setOpen(false)} /> : null}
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
    <>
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
      {badges.some(isClickable) ? (
        <p className="player-badges__hint">👆 Tap a badge marked › to see every win</p>
      ) : null}
    </>
  );
};
