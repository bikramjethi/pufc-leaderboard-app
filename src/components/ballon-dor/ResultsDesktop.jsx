import { NomineeStats } from "./ballot-parts.jsx";
import { Avatar, HiddenSlots, Points, ResultsHero, VoteChips } from "./results-parts.jsx";

const MEDAL = { 1: "🥇", 2: "🥈", 3: "🥉" };

const Winner = ({ row, fresh }) => (
  <li className={`bd-res__item bd-res__winner${fresh ? " is-new" : ""}`}>
    <span className="bd-res__crown" aria-hidden="true">👑</span>
    <span className="bd-res__banner">Ballon d'Or winner</span>
    <Avatar row={row} size="xl" />
    <h3 className="bd-res__winner-name">{row.player_name}</h3>
    <Points value={row.points} big />
    <VoteChips row={row} />
    <NomineeStats nominee={row} className="bd-res__stats" />
  </li>
);

const Podium = ({ row, fresh }) => (
  <li className={`bd-res__item bd-res__podium bd-res__podium--${row.place}${fresh ? " is-new" : ""}`}>
    <span className="bd-res__medal" aria-hidden="true">{MEDAL[row.place]}</span>
    <Avatar row={row} size="lg" />
    <div className="bd-res__podium-text">
      <span className="bd-res__place-label">{row.place === 2 ? "Runner-up" : "Third place"}</span>
      <h3 className="bd-res__name">{row.player_name}</h3>
      <VoteChips row={row} />
    </div>
    <Points value={row.points} big />
    <NomineeStats nominee={row} className="bd-res__stats" />
  </li>
);

const Row = ({ row, fresh }) => (
  <li className={`bd-res__item bd-res__row${fresh ? " is-new" : ""}`}>
    <span className="bd-res__rank">#{row.place}</span>
    <Avatar row={row} size="sm" />
    <h3 className="bd-res__name">{row.player_name}</h3>
    <VoteChips row={row} />
    <NomineeStats nominee={row} className="bd-res__stats bd-res__stats--row" />
    <Points value={row.points} />
  </li>
);

/** Wide screens: a hero winner card, big podium cards for 2nd and 3rd, then a table-like row for every other place. */
export const ResultsDesktop = ({ season, title, view, fresh }) => (
  <div className="bd-res bd-res--desktop">
    <ResultsHero season={season} title={title} status={season.status} complete={view.complete} />
    <HiddenSlots hidden={view.hidden} />
    <ol className="bd-res__list" aria-live="polite">
      {view.ordered.map((row) =>
        row.place === 1 ? (
          <Winner key={row.place} row={row} fresh={fresh.has(row.place)} />
        ) : row.place <= 3 ? (
          <Podium key={row.place} row={row} fresh={fresh.has(row.place)} />
        ) : (
          <Row key={row.place} row={row} fresh={fresh.has(row.place)} />
        )
      )}
    </ol>
  </div>
);
