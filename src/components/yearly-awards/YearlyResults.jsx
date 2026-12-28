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
        <span className="ya-award__emoji" aria-hidden="true">{award.emoji}</span>
        <div className="ya-award__titles">
          <strong className="ya-award__label">{award.label}</strong>
          {bracket ? <small className="ya-award__bracket">{bracket}</small> : null}
        </div>
      </div>
      {winner ? (
        <div className="ya-result__winner">
          <Avatar row={winner} size="md" />
          <strong>{winner.player_name}</strong>
        </div>
      ) : (
        <p className="ya-result__none">No votes this year</p>
      )}
      {joint ? <small className="ya-result__joint">Joint winner</small> : null}
    </article>
  );
};

/** The winners of a published season: one tile per winner, in the season's award order. */
export const YearlyResults = ({ title, awards }) => (
  <div className="ya-page ya-results">
    <header className="ya-head">
      <div className="ya-head__top">
        <h2 className="ya-head__title">{title}</h2>
        <span className="bd-chip bd-chip--open">Winners</span>
      </div>
      <p className="ya-head__text">The votes are in. Here are the winners.</p>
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
