import { PlaceCard } from "./PlaceCard.jsx";
import { HiddenSlots, ResultsHero } from "./results-parts.jsx";

/** Wide screens: the winner's hero card across the top, then 2nd and 3rd side by side, then two cards per row. */
export const ResultsDesktop = ({ season, title, view, fresh }) => (
  <div className="bd-res bd-res--desktop">
    <ResultsHero season={season} title={title} status={season.status} complete={view.complete} />
    <HiddenSlots hidden={view.hidden} />
    <ol className="bd-res__list" aria-live="polite">
      {view.ordered.map((row) => (
        <PlaceCard key={row.place} row={row} fresh={fresh.has(row.place)} />
      ))}
    </ol>
  </div>
);
