import { bracketText } from "../../utils/yearly-awards.js";
import { Avatar } from "../ballon-dor/results-parts.jsx";

/**
 * One tile: an award and one winner. An award with several winners (a tie on votes) gets one tile per
 * winner, each marked as a joint winner; an award nobody voted for gets a single "No votes" tile.
 */
const ResultTile = ({ award, winner, joint }) => {
  const bracket = bracketText(award.description);
  return (
    <article className={`ya-result${joint ? " ya-result--joint" : ""}`}>
      <div className="ya-result__head">
        <span className="ya-result__emoji" aria-hidden="true">{award.emoji}</span>
        <div className="ya-award__titles">
          <strong className="ya-result__label">{award.label}</strong>
          {bracket ? <small className="ya-award__bracket">{bracket}</small> : null}
        </div>
      </div>
      {winner ? (
        <div className="ya-result__winner">
          <Avatar row={winner} size="xl" />
          <strong className="ya-result__name">{winner.player_name}</strong>
          {winner.votes != null ? <span className="ya-result__votes">{winner.votes} {winner.votes === 1 ? "vote" : "votes"}</span> : null}
        </div>
      ) : (
        <p className="ya-result__none">No votes this year</p>
      )}
      {joint ? <small className="ya-result__joint">Joint winner</small> : null}
    </article>
  );
};

/**
 * The winners of a season: one tile per winner (with their vote count), in the season's award order. With
 * `preview` (admins, before publishing) the header says so and the winners are those of the votes so far.
 */
export const YearlyResults = ({ title, awards, preview = false }) => (
  <div className="ya-page ya-results">
    <header className="ya-head">
      <div className="ya-head__top">
        <h2 className="ya-head__title">{title}</h2>
        <span className="bd-chip bd-chip--open">{preview ? "Preview" : "Winners"}</span>
      </div>
      <p className="ya-head__text">{preview ? "How the winners would look if you published right now, from the votes so far." : "The votes are in. Here are the winners."}</p>
    </header>
    <div className="ya-grid ya-grid--results">
      {awards.flatMap((award) =>
        award.winners.length === 0
          ? [<ResultTile key={`${award.award_id}-none`} award={award} winner={null} joint={false} />]
          : award.winners.map((winner) => (
              <ResultTile key={`${award.award_id}-${winner.player_id}`} award={award} winner={winner} joint={award.winners.length > 1} />
            ))
      )}
    </div>
  </div>
);
