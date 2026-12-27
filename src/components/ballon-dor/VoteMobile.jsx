import { CHOICES, CHOICE_LABELS, isBallotComplete } from "../../utils/ballon-dor.js";
import { HeldBadge, NomineeStats, PickButtons, SearchBox, VoteHeader } from "./ballot-parts.jsx";

/** Phones: one compact row per nominee, with the ballot pinned to the bottom of the screen. */
export const VoteMobile = ({ vote }) => {
  const { season, title, nominees, shown, ballot, query, setQuery, canVote, dirty, busy, notice, error, byId, hasSaved, onCancel, onPick, onClear, onSubmit } = vote;
  const complete = isBallotComplete(ballot);

  return (
    <div className="bd-vote bd-vote--mobile">
      <VoteHeader season={season} title={title} open={canVote} />
      <SearchBox query={query} onQuery={setQuery} count={shown.length} total={nominees.length} />
      {shown.length === 0 ? <p className="bd-empty">No nominee matches "{query}".</p> : null}
      <ul className="bd-list" aria-label="Nominees">
        {shown.map((nominee) => (
          <li key={nominee.player_id} className="bd-row">
            <div className="bd-row__head">
              <h3 className="bd-row__name">{nominee.player_name}</h3>
              <HeldBadge nominee={nominee} ballot={ballot} />
            </div>
            <NomineeStats nominee={nominee} className="bd-stats--compact" />
            {canVote ? <PickButtons nominee={nominee} ballot={ballot} onPick={onPick} disabled={busy} /> : null}
          </li>
        ))}
      </ul>

      <div className="bd-bar" role="region" aria-label="Your ballot">
        <ol className="bd-bar__slots">
          {CHOICES.map((choice) => {
            const nominee = byId.get(ballot[choice]);
            return (
              <li key={choice} className={`bd-bar__slot${nominee ? " is-filled" : ""}`}>
                <span className={`bd-slot__rank bd-slot__rank--${choice}`}>{CHOICE_LABELS[choice]}</span>
                <span className="bd-bar__name">{nominee ? nominee.player_name : "—"}</span>
                {canVote && nominee && !busy ? (
                  <button type="button" className="bd-slot__clear" onClick={() => onClear(choice)} aria-label={`Remove ${nominee.player_name}`}>
                    ✕
                  </button>
                ) : null}
              </li>
            );
          })}
        </ol>
        {canVote ? (
          <button type="button" className="btn btn-primary bd-bar__submit" onClick={onSubmit} disabled={busy || !complete || !dirty}>
            {busy ? "Saving..." : dirty ? "Submit vote" : complete ? "Saved ✓" : "Pick 3"}
          </button>
        ) : !complete ? (
          <p className="bd-ballot__hint">You did not vote this season.</p>
        ) : null}
        {canVote && hasSaved ? <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy}>Cancel, keep my saved vote</button> : null}
        {notice ? <p className="bd-ballot__notice">{notice}</p> : null}
        {error ? <p className="error-message">{error}</p> : null}
      </div>
    </div>
  );
};
