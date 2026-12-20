const formatDate = (timestamp) =>
  new Date(timestamp).toLocaleDateString(undefined, { day: "numeric", month: "short" });

const plural = (count, noun) => `${count} ${noun}${count === 1 ? "" : "s"}`;

const rankText = ({ rankChange, rank }) => {
  if (rankChange > 0) return `▲ ${rankChange} place${rankChange === 1 ? "" : "s"} up in goals (now #${rank})`;
  if (rankChange < 0) return `▼ ${-rankChange} place${rankChange === -1 ? "" : "s"} down in goals (now #${rank})`;
  return `Holding at #${rank} in goals`;
};

/** Rank movement, goals and games since the member's previous visit (saved on this browser). */
export const SinceVisitSection = ({ diff }) => {
  if (!diff) return null;
  const nothingNew = diff.rankChange === 0 && diff.goals === 0 && diff.newGames === 0;

  return (
    <div className="modal-section member-since-visit">
      <h3 className="modal-section-title">Since your last visit · {formatDate(diff.since)}</h3>
      {nothingNew ? (
        <p className="since-visit-empty">Nothing new yet. Check back after the next game.</p>
      ) : (
        <ul className="since-visit-lines">
          <li>{rankText(diff)}</li>
          {diff.goals > 0 && <li>⚽ You scored {plural(diff.goals, "goal")}</li>}
          {diff.newGames > 0 && (
            <li>
              🗓️ {plural(diff.newGames, "game")} played: you were in {diff.played}
              {diff.missed > 0 ? ` and missed ${diff.missed}` : ""}
            </li>
          )}
        </ul>
      )}
    </div>
  );
};
