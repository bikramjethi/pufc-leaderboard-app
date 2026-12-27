import { CHOICES, choiceOf, isBallotComplete } from "../../utils/ballon-dor.js";
import { BallotSlot, HeldBadge, Monogram, NomineeTiles, PickButtons, SearchBox, VoteHeader } from "./ballot-parts.jsx";
import { CompareTable, RankPill, SortBar, ViewToggle } from "./compare-parts.jsx";

/** Desktop and tablet: a grid of nominee cards with a ballot panel that stays beside it while you scroll. */
export const VoteDesktop = ({ vote }) => {
  const { season, title, nominees, shown, ballot, query, setQuery, leaders, sortKey, setSortKey, view, setView, canVote, dirty, busy, notice, error, byId, hasSaved, onCancel, onPick, onClear, onSubmit } = vote;
  const complete = isBallotComplete(ballot);
  const points = { 1: season.points_first, 2: season.points_second, 3: season.points_third };

  return (
    <div className="bd-vote bd-vote--desktop">
      <VoteHeader season={season} title={title} open={canVote} clockOffset={vote.clockOffset} onElapsed={vote.onElapsed} />
      <div className="bd-vote__body">
        <section className="bd-vote__nominees" aria-label="Nominees">
          <div className="bd-toolbar">
            <SearchBox query={query} onQuery={setQuery} count={shown.length} total={nominees.length} />
            <ViewToggle view={view} onView={setView} />
          </div>
          {view === "cards" ? <SortBar sortKey={sortKey} onSort={setSortKey} /> : null}
          {shown.length === 0 ? <p className="bd-empty">No nominee matches "{query}".</p> : null}
          {view === "table" ? (
            <CompareTable nominees={shown} leaders={leaders} ballot={ballot} canVote={canVote} busy={busy} sortKey={sortKey} onSort={setSortKey} onPick={onPick} />
          ) : null}
          <ul className="bd-grid" hidden={view === "table"}>
            {shown.map((nominee) => {
              const held = choiceOf(ballot, nominee.player_id);
              return (
                <li key={nominee.player_id} className={`bd-card${held ? ` is-held is-held-${held}` : ""}`}>
                  <div className="bd-card__head">
                    <Monogram name={nominee.player_name} held={held} />
                    <h3 className="bd-card__name">{nominee.player_name}</h3>
                    <RankPill nominee={nominee} sortKey={sortKey} leaders={leaders} />
                    <HeldBadge nominee={nominee} ballot={ballot} />
                  </div>
                  <NomineeTiles nominee={nominee} leaders={leaders} />
                  {canVote ? <PickButtons nominee={nominee} ballot={ballot} onPick={onPick} disabled={busy} /> : null}
                </li>
              );
            })}
          </ul>
        </section>

        <aside className="bd-ballot" aria-label="Your ballot">
          <h3 className="bd-ballot__title">{canVote ? "Your ballot" : "Your votes"}</h3>
          <ol className="bd-slots">
            {CHOICES.map((choice) => (
              <BallotSlot key={choice} choice={choice} nominee={byId.get(ballot[choice])} points={points[choice]} onClear={onClear} editable={canVote && !busy} />
            ))}
          </ol>
          {canVote ? (
            <>
              <button type="button" className="btn btn-primary bd-ballot__submit" onClick={onSubmit} disabled={busy || !complete || !dirty}>
                {busy ? "Saving..." : dirty ? "Submit my vote" : complete ? "Vote saved" : "Submit my vote"}
              </button>
              {hasSaved ? <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy}>Cancel, keep my saved vote</button> : null}
              {!complete ? <p className="bd-ballot__hint">Pick all three to submit.</p> : null}
            </>
          ) : !complete ? (
            <p className="bd-ballot__hint">You did not vote this season.</p>
          ) : null}
          {notice ? <p className="bd-ballot__notice">{notice}</p> : null}
          {error ? <p className="error-message">{error}</p> : null}
        </aside>
      </div>
    </div>
  );
};
