import { NomineeStats } from "./ballot-parts.jsx";
import { Avatar, HiddenSlots, Points, ResultsHero, VoteChips } from "./results-parts.jsx";

const MEDAL = { 1: "🥇", 2: "🥈", 3: "🥉" };

const Card = ({ row, fresh }) => {
  const top = row.place <= 3;
  return (
    <li className={`bd-res__item bd-card-m bd-card-m--${top ? row.place : "other"}${row.place === 1 ? " bd-res__winner" : ""}${fresh ? " is-new" : ""}`}>
      {row.place === 1 ? <span className="bd-res__banner">👑 Ballon d'Or winner</span> : null}
      <div className="bd-card-m__head">
        <span className="bd-card-m__rank">{top ? MEDAL[row.place] : `#${row.place}`}</span>
        <Avatar row={row} size={row.place === 1 ? "lg" : "md"} />
        <h3 className="bd-card-m__name">{row.player_name}</h3>
        <Points value={row.points} big={top} />
      </div>
      <VoteChips row={row} />
      {top ? <NomineeStats nominee={row} className="bd-stats--compact" /> : null}
    </li>
  );
};

/** Phones: one full-width card per place, the top three with their stats too. */
export const ResultsMobile = ({ season, title, view, fresh }) => (
  <div className="bd-res bd-res--mobile">
    <ResultsHero season={season} title={title} status={season.status} complete={view.complete} />
    <HiddenSlots hidden={view.hidden} />
    <ol className="bd-res__list" aria-live="polite">
      {view.ordered.map((row) => (
        <Card key={row.place} row={row} fresh={fresh.has(row.place)} />
      ))}
    </ol>
  </div>
);
