import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { BADGE_TYPES } from "../../utils/badges/badge-types.js";
import "./BadgeWinsModal.css";

const WHAT = {
  monthlyTopScorer: { noun: "month", unit: "months" },
  weeklyTopScorer: { noun: "week", unit: "weeks" },
  matchDayHero: { noun: "match day", unit: "match days" },
};

/** The wins of one badge grouped by season, newest season first (the wins arrive newest first). */
const groupBySeason = (wins) => {
  const groups = [];
  wins.forEach((win) => {
    const last = groups[groups.length - 1];
    if (last?.season === win.season) last.wins.push(win);
    else groups.push({ season: win.season, wins: [win] });
  });
  return groups;
};

const goalsText = (goals) => `${goals} ${goals === 1 ? "goal" : "goals"}`;

/**
 * The months, weeks or match days a count badge (monthlyTopScorer, weeklyTopScorer, matchDayHero) was
 * won for. `badge.wins` is built in utils/badges/scorer-badges.js. Closes on Esc, the backdrop and the
 * Close button, and puts the focus back on whatever opened it.
 */
export const BadgeWinsModal = ({ badge, onClose }) => {
  const closeButton = useRef(null);
  const kind = BADGE_TYPES[badge.type];
  const what = WHAT[badge.type];
  const groups = groupBySeason(badge.wins ?? []);

  useEffect(() => {
    const opener = document.activeElement;
    closeButton.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
      // The close button is the only control inside, so keep the focus on it.
      if (event.key === "Tab") {
        event.preventDefault();
        closeButton.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return createPortal(
    <div
      className="wins-modal__overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="wins-modal" role="dialog" aria-modal="true" aria-labelledby="wins-modal-title">
        <header className="wins-modal__head">
          <h3 id="wins-modal-title">
            <span aria-hidden="true">{kind?.icon}</span> {kind?.title}
          </h3>
          <p className="wins-modal__sub">
            Won {badge.value} {badge.value === 1 ? what.noun : what.unit}
          </p>
        </header>
        <div className="wins-modal__body">
          {groups.map((group) => (
            <section key={group.season} className="wins-modal__season">
              <h4>
                {group.season} <span>×{group.wins.length}</span>
              </h4>
              <ul>
                {group.wins.map((win, index) => (
                  <li key={`${win.label}-${index}`} className="wins-modal__row">
                    <span className="wins-modal__label">{win.label}</span>
                    <span className="wins-modal__meta">
                      {win.result ? <span className="wins-modal__result">{win.result}</span> : null}
                      {win.shared ? (
                        <span className="wins-modal__shared" title="Someone else scored the same number of goals">
                          shared
                        </span>
                      ) : null}
                      <strong>{goalsText(win.goals)}</strong>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <button ref={closeButton} type="button" className="btn btn-primary wins-modal__close" onClick={onClose}>
          Close
        </button>
      </div>
    </div>,
    document.body
  );
};
