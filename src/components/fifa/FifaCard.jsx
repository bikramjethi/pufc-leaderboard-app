import { getPlayerPhotoUrl } from "../../services/supabase/data";
import { statLabels, tierFor } from "../../utils/fifa-cards.js";
import { roleLabel } from "../../utils/player-roles.js";
import "./Fifa.css";

const LEFT_COLUMN = ["pac", "sho", "pas"];
const RIGHT_COLUMN = ["dri", "def", "phy"];

const Silhouette = () => (
  <svg className="fifa-card__silhouette" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <circle cx="50" cy="34" r="17" />
    <path d="M14 96c0-22 15-36 36-36s36 14 36 36z" />
  </svg>
);

/**
 * A FIFA-style player card. `stats` is { pac, sho, pas, dri, def, phy }, `ovr` the overall rating,
 * `playerType` ("False 9") only feeds the accessible label. `photo` the member's profile photo ({ path, version }) or null for a silhouette. Goalkeepers
 * automatically get their own stat names (DIV, HAN, KIC, REF, SPE, POS).
 */
export const FifaCard = ({ name, position, stats, ovr, photo = null, playerType = "" }) => {
  const labels = statLabels(position);
  const tier = tierFor(ovr);
  const url = getPlayerPhotoUrl(photo);
  const renderStat = (key) => (
    <li key={key}>
      <strong>{stats[key]}</strong> <span>{labels[key]}</span>
    </li>
  );

  return (
    <div className={`fifa-card fifa-card--${tier.id}`} role="img" aria-label={`${name}, ${roleLabel(position, playerType)}, overall ${ovr}, ${tier.label} card`}>
      <div className="fifa-card__shape" aria-hidden="true">
        <div className="fifa-card__rating">
          <span className="fifa-card__ovr">{ovr}</span>
          <span className="fifa-card__pos">{position}</span>
          <span className="fifa-card__badge">⚽</span>
        </div>
        <div className="fifa-card__photo">{url ? <img src={url} alt="" loading="lazy" /> : <Silhouette />}</div>
        <div className="fifa-card__name">{name}</div>
        <div className="fifa-card__stats">
          <ul>{LEFT_COLUMN.map(renderStat)}</ul>
          <ul>{RIGHT_COLUMN.map(renderStat)}</ul>
        </div>
      </div>
    </div>
  );
};
