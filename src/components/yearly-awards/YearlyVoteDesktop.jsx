import { AwardPicker, SubmitRow, YearlyHeader } from "./yearly-parts.jsx";

/** Wider screens: the awards in a two-column grid, the submit row under the header and again at the bottom. */
export const YearlyVoteDesktop = ({ vote }) => {
  const { title, season, awards, candidates, ballot, canVote, busy, onPick, clockOffset, onElapsed } = vote;
  return (
    <div className="ya-page ya-page--desktop">
      <YearlyHeader title={title} open={canVote} closesAt={season.voting_closes_at} clockOffset={clockOffset} onElapsed={onElapsed}>
        {canVote ? <SubmitRow vote={vote} /> : null}
      </YearlyHeader>
      <div className="ya-grid">
        {awards.map((award) => (
          <AwardPicker key={award.id} award={award} candidates={candidates[award.id] ?? []} value={ballot[award.id]} onChange={onPick} disabled={!canVote || busy} />
        ))}
      </div>
      {canVote ? <SubmitRow vote={vote} /> : null}
    </div>
  );
};
