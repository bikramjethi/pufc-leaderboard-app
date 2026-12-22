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

// A small football in the card's own colour (an emoji looks different on every phone).
const Ball = () => (
  <svg className="fifa-card__badge" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.6" />
    <path d="M12 7.2l4.2 3-1.6 5H9.4l-1.6-5z" fill="currentColor" />
    <path d="M12 7.2V2.2M16.2 10.2l4.6-1.5M14.6 15.2l2.8 4M9.4 15.2l-2.8 4M7.8 10.2L3.2 8.7" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

const isNumber = (value) => value !== "" && value !== null && Number.isFinite(Number(value));

/**
 * A FIFA-style player card. `stats` is { pac, sho, pas, dri, def, phy }, `ovr` the overall rating,
 * `playerType` ("False 9") only feeds the accessible label. `photo` the member's profile photo ({ path, version }) or null for a silhouette. Goalkeepers
 * automatically get their own stat names (DIV, HAN, KIC, REF, SPE, POS).
 * A card whose `ovr` is not a number yet (e.g. "--" while rating) is drawn neutral and "unrated", so
 * it is not mistaken for a real bronze card; stats that are not numbers show dimmed.
 */
export const FifaCard = ({ name, position, stats, ovr, photo = null, playerType = "" }) => {
  const labels = statLabels(position);
  const unrated = !isNumber(ovr);
  const tier = unrated ? { id: "unrated", label: "Unrated" } : tierFor(ovr);
  const url = getPlayerPhotoUrl(photo);
  const renderStat = (key) => (
    <li key={key} className={isNumber(stats[key]) ? undefined : "fifa-card__stat--empty"}>
      <strong>{stats[key]}</strong> <span>{labels[key]}</span>
    </li>
  );

  return (
    <div
      className={`fifa-card fifa-card--${tier.id}`}
      role="img"
      aria-label={unrated ? `${name}, ${roleLabel(position, playerType)}, not rated yet` : `${name}, ${roleLabel(position, playerType)}, overall ${ovr}, ${tier.label} card`}
    >
      <div className="fifa-card__shape" aria-hidden="true">
        <div className="fifa-card__rating">
          <span className="fifa-card__ovr-label">OVR</span>
          <span className="fifa-card__ovr">{unrated ? "?" : ovr}</span>
          <span className="fifa-card__pos">{position}</span>
          <Ball />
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
