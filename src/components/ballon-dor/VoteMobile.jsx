import { useRef } from "react";
import { CHOICES, choiceOf, isBallotComplete } from "../../utils/ballon-dor.js";
import { BallotSlot, HeldBadge, Monogram, NomineeTiles, PickButtons, SearchBox, VoteHeader } from "./ballot-parts.jsx";
import { CompareHint, CompareSheet, CompareToggle, RankPill, SortBar } from "./compare-parts.jsx";

/**
 * Phones: your ballot and the submit button sit at the top, right under the header, so nobody has to
 * scroll to the end of a long list to submit. A slim bar at the bottom shows how many picks are made and
 * jumps back up to the ballot.
 */
export const VoteMobile = ({ vote }) => {
  const { season, title, nominees, shown, ballot, query, setQuery, leaders, sortKey, setSortKey, compareIds, compared, compareOpen, setCompareOpen, onToggleCompare, onRemoveCompare, onClearCompare, canVote, dirty, busy, notice, error, byId, hasSaved, onCancel, onPick, onClear, onSubmit } = vote;
  const complete = isBallotComplete(ballot);
  const picked = CHOICES.filter((choice) => ballot[choice] != null).length;
  const ballotRef = useRef(null);

  const toBallot = () => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    ballotRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };

  return (
    <div className="bd-vote bd-vote--mobile">
      <VoteHeader season={season} title={title} open={canVote} clockOffset={vote.clockOffset} onElapsed={vote.onElapsed} />

      <section className="bd-ballot bd-ballot--top" ref={ballotRef} aria-label="Your ballot">
        <h3 className="bd-ballot__title">{canVote ? "Your ballot" : "Your votes"}</h3>
        <ol className="bd-slots">
          {CHOICES.map((choice) => (
            <BallotSlot key={choice} choice={choice} nominee={byId.get(ballot[choice])} onClear={onClear} editable={canVote && !busy} showPoints={false} />
          ))}
        </ol>
        {canVote ? (
          <>
            <button type="button" className="btn btn-primary bd-ballot__submit" onClick={onSubmit} disabled={busy || !complete || !dirty}>
              {busy ? "Saving..." : !complete ? `Pick ${3 - picked} more to submit` : dirty ? "Submit my vote" : "Vote saved ✓"}
            </button>
            {hasSaved ? <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy}>Cancel, keep my saved vote</button> : null}
          </>
        ) : !complete ? (
          <p className="bd-ballot__hint">You did not vote this season.</p>
        ) : null}
        {notice ? <p className="bd-ballot__notice">{notice}</p> : null}
        {error ? <p className="error-message">{error}</p> : null}
      </section>

      <SearchBox query={query} onQuery={setQuery} count={shown.length} total={nominees.length} />
      <SortBar sortKey={sortKey} onSort={setSortKey} />
      <CompareHint count={compareIds.length} onOpen={() => setCompareOpen(true)} onClear={onClearCompare} />
      {shown.length === 0 ? <p className="bd-empty">No nominee matches "{query}".</p> : null}
      <ul className="bd-list" aria-label="Nominees">
        {shown.map((nominee) => {
          const held = choiceOf(ballot, nominee.player_id);
          return (
            <li key={nominee.player_id} className={`bd-row${held ? ` is-held is-held-${held}` : ""}`}>
              <div className="bd-row__head">
                <Monogram name={nominee.player_name} held={held} />
                <h3 className="bd-row__name">{nominee.player_name}</h3>
                <RankPill nominee={nominee} sortKey={sortKey} leaders={leaders} />
                <HeldBadge nominee={nominee} ballot={ballot} />
                <CompareToggle nominee={nominee} selected={compareIds.includes(nominee.player_id)} full={compareIds.length >= 3} onToggle={onToggleCompare} />
              </div>
              <NomineeTiles nominee={nominee} leaders={leaders} />
              {canVote ? <PickButtons nominee={nominee} ballot={ballot} onPick={onPick} disabled={busy} /> : null}
            </li>
          );
        })}
      </ul>

      {compareOpen && compared.length >= 2 ? (
        <CompareSheet nominees={compared} ballot={ballot} canVote={canVote} busy={busy} onPick={onPick} onRemove={onRemoveCompare} onClose={() => setCompareOpen(false)} />
      ) : null}

      {canVote ? (
        <div className="bd-bar" role="region" aria-label="Ballot progress">
          {compareIds.length > 0 ? (
            <button type="button" className="btn btn-secondary bd-bar__compare" disabled={compareIds.length < 2} onClick={() => setCompareOpen(true)}>
              {compareIds.length < 2 ? "⚖️ Pick one more to compare" : `⚖️ Compare ${compareIds.length} players`}
            </button>
          ) : null}
          <div className="bd-bar__progress">
            <span className="bd-bar__count">
              <strong>{picked}</strong> of 3 picked
            </span>
            <button type="button" className={`btn ${complete && dirty ? "btn-primary" : "btn-secondary"}`} onClick={toBallot}>
              {complete && dirty ? "Review & submit ↑" : "Go to my ballot ↑"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};
