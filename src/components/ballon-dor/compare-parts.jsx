import { useEffect } from "react";
import { NOMINEE_STATS, choiceOf, isStatLeader, statApplies, statRatio, statValue } from "../../utils/ballon-dor.js";
import { Monogram, PickButtons } from "./ballot-parts.jsx";

/** Sort chips: A to Z, or any one stat, best first. Used above the cards on desktop and phones. */
export const SortBar = ({ sortKey, onSort }) => (
  <div className="bd-sort" role="group" aria-label="Sort nominees">
    <span className="bd-sort__label">Sort by</span>
    <div className="bd-sort__chips">
      <button type="button" className={`bd-sort__chip${sortKey === "name" ? " is-active" : ""}`} aria-pressed={sortKey === "name"} onClick={() => onSort("name")}>
        A to Z
      </button>
      {NOMINEE_STATS.map((stat) => (
        <button
          key={stat.key}
          type="button"
          className={`bd-sort__chip${sortKey === stat.key ? " is-active" : ""}`}
          aria-pressed={sortKey === stat.key}
          onClick={() => onSort(stat.key)}
        >
          <span aria-hidden="true">{stat.icon}</span> {stat.short}
        </button>
      ))}
    </div>
  </div>
);

/** Cards or the comparison table (desktop). */
export const ViewToggle = ({ view, onView }) => (
  <div className="bd-viewtoggle" role="group" aria-label="View">
    <button type="button" className={view === "cards" ? "is-active" : ""} aria-pressed={view === "cards"} onClick={() => onView("cards")}>
      🗂 Cards
    </button>
    <button type="button" className={view === "table" ? "is-active" : ""} aria-pressed={view === "table"} onClick={() => onView("table")}>
      📊 Compare
    </button>
  </div>
);

/** "#3 of 31" for the stat the list is sorted by; nothing while sorted A to Z. */
export const RankPill = ({ nominee, sortKey, leaders }) => {
  const rank = sortKey === "name" ? null : leaders?.[sortKey]?.ranks.get(nominee.player_id);
  return rank ? <span className="bd-rankpill">#{rank} of {leaders[sortKey].count}</span> : null;
};

/**
 * Desktop: every nominee in one table. Each stat cell has a bar and a tint that grow with how close it is
 * to the best value; the best value in each column is marked. Column headers sort; the pick buttons work here too.
 */
export const CompareTable = ({ nominees, leaders, ballot, canVote, busy, sortKey, onSort, onPick }) => (
  <div className="bd-compare-wrap">
    <table className="bd-compare">
      <thead>
        <tr>
          <th scope="col">
            <button type="button" className={`bd-compare__sort${sortKey === "name" ? " is-active" : ""}`} onClick={() => onSort("name")}>
              Player{sortKey === "name" ? " ▲" : ""}
            </button>
          </th>
          {NOMINEE_STATS.map((stat) => (
            <th key={stat.key} scope="col" aria-sort={sortKey === stat.key ? "descending" : "none"}>
              <button type="button" className={`bd-compare__sort${sortKey === stat.key ? " is-active" : ""}`} onClick={() => onSort(stat.key)}>
                <span aria-hidden="true">{stat.icon}</span> {stat.short}
                {sortKey === stat.key ? " ▼" : ""}
              </button>
            </th>
          ))}
          {canVote ? <th scope="col">Your pick</th> : null}
        </tr>
      </thead>
      <tbody>
        {nominees.map((nominee) => {
          const held = choiceOf(ballot, nominee.player_id);
          return (
            <tr key={nominee.player_id} className={held ? `is-held is-held-${held}` : ""}>
              <th scope="row" className="bd-compare__player">
                <Monogram name={nominee.player_name} held={held} />
                <span>{nominee.player_name}</span>
              </th>
              {NOMINEE_STATS.map((stat) =>
                !statApplies(stat, nominee) ? (
                  <td key={stat.key} className="bd-compare__cell is-na" aria-label="not applicable">
                    <span className="bd-compare__value">–</span>
                  </td>
                ) : (
                <td
                  key={stat.key}
                  className={`bd-compare__cell${isStatLeader(nominee, stat.key, leaders) ? " is-best" : ""}`}
                  style={{ "--bd-r": statRatio(nominee, stat.key, leaders) }}
                >
                  <span className="bd-compare__bar" aria-hidden="true" />
                  <span className="bd-compare__value">
                    {isStatLeader(nominee, stat.key, leaders) ? <span aria-label="best">★ </span> : null}
                    {stat.format(nominee)}
                  </span>
                </td>
                )
              )}
              {canVote ? (
                <td className="bd-compare__pick">
                  <PickButtons nominee={nominee} ballot={ballot} onPick={onPick} disabled={busy} />
                </td>
              ) : null}
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

/** Phones: a "Compare" toggle in the head of a nominee card; it is disabled once three players are chosen. */
export const CompareToggle = ({ nominee, selected, full, onToggle }) => (
  <button
    type="button"
    className={`bd-cmp-toggle${selected ? " is-on" : ""}`}
    aria-pressed={selected}
    aria-label={`${selected ? "Remove" : "Add"} ${nominee.player_name} ${selected ? "from" : "to"} the comparison`}
    disabled={!selected && full}
    onClick={() => onToggle(nominee.player_id)}
  >
    ⚖️ {selected ? "Added" : "Compare"}
  </button>
);

/**
 * Phones: a line right under the sort chips that says compare exists and how it works, then turns into the
 * button that opens the side-by-side once two players are added (so nobody has to scroll for it).
 */
export const CompareHint = ({ count, onOpen, onClear }) =>
  count >= 2 ? (
    <div className="bd-hint bd-hint--ready">
      <button type="button" className="btn btn-primary" onClick={onOpen}>
        ⚖️ Compare {count} players
      </button>
      <button type="button" className="bd-hint__clear" onClick={onClear}>
        Clear
      </button>
    </div>
  ) : (
    <p className="bd-hint">
      ⚖️ {count === 1 ? "1 player added. Add one more to compare them." : "Tap Compare on up to 3 players to see them side by side."}
    </p>
  );

/**
 * Phones: the chosen players side by side, one column each. Bars are relative to the best of the chosen
 * players (so the difference between them is easy to see) and the best value in each row is highlighted.
 * The pick buttons are at the bottom so a decision can be made without leaving the sheet.
 */
export const CompareSheet = ({ nominees, ballot, canVote, busy, onPick, onRemove, onClose }) => {
  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const columns = { gridTemplateColumns: `repeat(${nominees.length}, minmax(0, 1fr))` };
  return (
    <div className="bd-sheet" role="dialog" aria-modal="true" aria-label="Compare players" onClick={onClose}>
      <div className="bd-sheet__panel" onClick={(event) => event.stopPropagation()}>
        <header className="bd-sheet__head">
          <h3>Compare players</h3>
          <button type="button" className="bd-sheet__close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        <div className="bd-sheet__grid" style={columns}>
          {nominees.map((nominee) => (
            <div key={nominee.player_id} className="bd-sheet__who">
              <Monogram name={nominee.player_name} held={choiceOf(ballot, nominee.player_id)} />
              <strong>{nominee.player_name}</strong>
              <button type="button" className="bd-sheet__remove" onClick={() => onRemove(nominee.player_id)}>
                Remove
              </button>
            </div>
          ))}
          {NOMINEE_STATS.map((stat) => {
            const applies = (nominee) => statApplies(stat, nominee);
            // A role-specific stat (clean sheets, goals per game) is compared only between the players it applies to, and left out when none are chosen.
            if (!nominees.some(applies)) return null;
            const values = nominees.map((nominee) => (applies(nominee) ? statValue(nominee, stat.key) : -1));
            const best = Math.max(...values);
            return (
              <div key={stat.key} className="bd-sheet__stat" style={{ display: "contents" }}>
                <div className="bd-sheet__label">
                  <span aria-hidden="true">{stat.icon}</span> {stat.label}
                </div>
                {nominees.map((nominee, index) => {
                  const value = values[index];
                  const isBest = best > 0 && value === best;
                  return (
                    <div key={nominee.player_id} className={`bd-sheet__cell${isBest ? " is-best" : ""}`} style={{ "--bd-r": best > 0 && value > 0 ? value / best : 0 }}>
                      <span className="bd-sheet__value">
                        {isBest ? "★ " : ""}
                        {applies(nominee) ? stat.format(nominee) : "–"}
                      </span>
                      <span className="bd-sheet__bar" aria-hidden="true" />
                    </div>
                  );
                })}
              </div>
            );
          })}
          {canVote
            ? nominees.map((nominee) => (
                <div key={nominee.player_id} className="bd-sheet__pick">
                  <PickButtons nominee={nominee} ballot={ballot} onPick={onPick} disabled={busy} />
                </div>
              ))
            : null}
        </div>
      </div>
    </div>
  );
};
