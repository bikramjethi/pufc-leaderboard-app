import { getDisplayName } from "../../utils/playerDisplayName";

const MAX_NAMES = 2;

const formatNames = (names) => {
  const shown = names.slice(0, MAX_NAMES).map(getDisplayName).join(" & ");
  return names.length > MAX_NAMES ? `${shown} +${names.length - MAX_NAMES}` : shown;
};

const plural = (count, noun) => `${count} ${noun}${count === 1 ? "" : "s"}`;

/** Goals standing among the players of the selected season: who to catch, who is close behind. */
export const ChaseSection = ({ chase, seasonLabel }) => {
  if (!chase) return null;
  const { rank, total, above, below, level } = chase;

  return (
    <div className="modal-section member-chase">
      <h3 className="modal-section-title">Chase list · Goals · {seasonLabel}</h3>
      <p className="chase-rank">
        <strong>#{rank}</strong> of {total}
      </p>
      <ul className="chase-lines">
        {above ? (
          <li>
            <span aria-hidden="true">⬆️</span> {plural(above.gap, "goal")} behind{" "}
            <strong>{formatNames(above.names)}</strong>
          </li>
        ) : (
          <li>
            <span aria-hidden="true">👑</span> You top the scorers
          </li>
        )}
        {level.length > 0 && (
          <li>
            <span aria-hidden="true">🤝</span> Level with <strong>{formatNames(level)}</strong>
          </li>
        )}
        {below && (
          <li>
            <span aria-hidden="true">⬇️</span> {plural(below.gap, "goal")} ahead of{" "}
            <strong>{formatNames(below.names)}</strong>
          </li>
        )}
      </ul>
    </div>
  );
};
