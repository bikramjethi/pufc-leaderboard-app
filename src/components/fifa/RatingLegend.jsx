import { RATING_BANDS } from "../../utils/fifa-cards.js";

/** What the numbers mean: a small legend shown beside the rating form. */
export const RatingLegend = () => (
  <aside className="rating-legend" aria-label="What the ratings mean">
    <strong className="rating-legend__title">Rate against our group, not the pros</strong>
    <ul>
      {RATING_BANDS.map((band) => (
        <li key={band.id}>
          <span className={`rating-band rating-band--${band.id}`}>{band.label}</span>
          <span className="rating-legend__range">{band.range}</span>
        </li>
      ))}
    </ul>
  </aside>
);
