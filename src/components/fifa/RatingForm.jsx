import { Select } from "../ui/index.js";
import {
  FIFA_POSITIONS,
  RATING_MAX,
  RATING_MIN,
  STAT_KEYS,
  isGoalkeeper,
  keyStats,
  statLabels,
  statNames,
} from "../../utils/fifa-cards.js";

/**
 * The rating inputs. The position comes first and decides everything below it: which names the six
 * stats get (goalkeepers differ), which ones are tagged "key", and which match-stat hints show.
 * Nothing is pre-filled: each stat stays empty until the rater sets it. `form` is
 * { position, stats: { pac: "", ... } } with the stats as strings from the inputs.
 */
export const RatingForm = ({ form, hints, disabled, onPositionChange, onStatChange }) => {
  const { position, stats } = form;
  const labels = statLabels(position);
  const names = statNames(position);
  const key = new Set(keyStats(position));

  return (
    <div className="fifa-form">
      <label className="fifa-form__field">
        <span className="fifa-form__title">1. Position</span>
        <Select value={position} disabled={disabled} onChange={(e) => onPositionChange(e.target.value)} aria-label="Position">
          <option value="">Choose a position...</option>
          {FIFA_POSITIONS.map(({ id, label }) => (
            <option key={id} value={id}>
              {id} · {label}
            </option>
          ))}
        </Select>
      </label>

      {position ? (
        <>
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
                  <input
                    id={`fifa-${stat}`}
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
                </div>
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
        </>
      ) : null}
    </div>
  );
};
