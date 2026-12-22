import {
  RATING_MAX,
  RATING_MIN,
  STAT_KEYS,
  isGoalkeeper,
  keyStats,
  ratingBandFor,
  statGuides,
  statLabels,
  statNames,
} from "../../utils/fifa-cards.js";
import { roleLabel } from "../../utils/player-roles.js";

/**
 * The rating inputs. The position is not chosen here: it is the player's official role (set by an
 * admin, so everyone rates the same role) and decides everything below it: which names the six stats
 * get (goalkeepers differ), which ones are tagged "key", and which match-stat hints show.
 * Nothing is pre-filled: each stat stays empty until the rater sets it. `role` is
 * { position, playerType } and `form` is { stats: { pac: "", ... } } with the stats as strings.
 */
export const RatingForm = ({ role, form, hints, disabled, onStatChange }) => {
  const { position, playerType } = role;
  const { stats } = form;
  const labels = statLabels(position);
  const names = statNames(position);
  const guides = statGuides(position);
  const key = new Set(keyStats(position));

  return (
    <div className="fifa-form">
      <div className="fifa-form__role">
        <span className="fifa-form__title">1. Position</span>
        <strong className="fifa-form__role-label">{roleLabel(position, playerType)}</strong>
        <p className="fifa-form__hint">Set by an admin, so everyone rates this player in the same role.</p>
      </div>

      <span className="fifa-form__title">
        2. Ratings, {RATING_MIN} to {RATING_MAX}
      </span>
      <p className="fifa-form__hint">
        {isGoalkeeper(position)
          ? "Goalkeeper ratings. Rate every one."
          : "Rate every stat. The ones tagged KEY count most for this position."}
      </p>
      {STAT_KEYS.map((stat) => {
        const value = stats[stat];
        const hint = hints?.[stat];
        return (
          <div className="fifa-form__stat" key={stat}>
            <div className="fifa-form__stat-head">
              <label htmlFor={`fifa-${stat}`}>
                <strong>{labels[stat]}</strong> {names[stat]}
                {key.has(stat) ? <span className="fifa-form__key">KEY</span> : null}
              </label>
              <span className="fifa-form__entry">
                {ratingBandFor(value) ? (
                  <span className={`rating-band rating-band--${ratingBandFor(value).id}`}>{ratingBandFor(value).label}</span>
                ) : null}
              <input
                id={`fifa-${stat}`}
                aria-describedby={guides[stat] ? `fifa-${stat}-guide` : undefined}
                type="number"
                inputMode="numeric"
                min={RATING_MIN}
                max={RATING_MAX}
                step="1"
                placeholder="--"
                value={value}
                disabled={disabled}
                onChange={(e) => onStatChange(stat, e.target.value)}
              />
              </span>
            </div>
            {guides[stat] ? (
              <p className="fifa-form__guide" id={`fifa-${stat}-guide`}>
                {guides[stat]}
              </p>
            ) : null}
            <input
              className={`fifa-form__slider${value === "" ? " fifa-form__slider--unset" : ""}`}
              type="range"
              min={RATING_MIN}
              max={RATING_MAX}
              step="1"
              value={value === "" ? 50 : value}
              disabled={disabled}
              onChange={(e) => onStatChange(stat, e.target.value)}
              aria-label={`${names[stat]} slider`}
            />
            {hint ? <p className="fifa-form__hint">💡 {hint}</p> : null}
          </div>
        );
      })}
    </div>
  );
};
