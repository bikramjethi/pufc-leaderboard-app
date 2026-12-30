import { PlaceCard } from "./PlaceCard.jsx";
import { HiddenSlots, ResultsHero } from "./results-parts.jsx";

/** Phones: one card per place in a single column, the winner first. */
export const ResultsMobile = ({ season, title, view, fresh }) => (
  <div className="bd-res bd-res--mobile">
    <ResultsHero season={season} title={title} status={season.status} complete={view.complete} />
    <HiddenSlots hidden={view.hidden} />
    <ol className="bd-res__list" aria-live="polite">
      {view.ordered.map((row) => (
        <PlaceCard key={row.place} row={row} fresh={fresh.has(row.place)} />
      ))}
    </ol>
  </div>
);
