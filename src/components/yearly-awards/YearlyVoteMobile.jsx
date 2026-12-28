import { AwardPicker, SubmitRow, YearlyHeader } from "./yearly-parts.jsx";

/** Phones: a short header, the submit bar right under it (not at the bottom of the page), then one award per row. */
export const YearlyVoteMobile = ({ vote }) => {
  const { title, season, awards, candidates, ballot, canVote, busy, onPick, clockOffset, onElapsed } = vote;
  return (
    <div className="ya-page ya-page--mobile">
      <YearlyHeader title={title} open={canVote} closesAt={season.voting_closes_at} clockOffset={clockOffset} onElapsed={onElapsed} />
      {canVote ? (
        <div className="ya-sticky">
          <SubmitRow vote={vote} compact />
        </div>
      ) : null}
      <div className="ya-list">
        {awards.map((award) => (
          <AwardPicker key={award.id} award={award} candidates={candidates[award.id] ?? []} value={ballot[award.id]} onChange={onPick} disabled={!canVote || busy} />
        ))}
      </div>
    </div>
  );
};
