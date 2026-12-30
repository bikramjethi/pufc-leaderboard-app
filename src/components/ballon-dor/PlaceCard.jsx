import { Avatar, Points, VoteMedals } from "./results-parts.jsx";

/** Card size by place: the winner is a hero card, 2nd and 3rd are large, everyone else is medium. */
const sizeOf = (place) => (place === 1 ? "winner" : place <= 3 ? "large" : "medium");
/** Colour family by place: gold, silver, bronze, then one accent for the rest of the top ten and a quiet one below. */
const toneOf = (place) => (place === 1 ? "gold" : place === 2 ? "silver" : place === 3 ? "bronze" : place <= 10 ? "top" : "rest");

const RIBBON = { 1: "👑 Ballon d'Or winner", 2: "🥈 Runner-up", 3: "🥉 Third place" };
const AVATAR_SIZE = { winner: "xl", large: "lg", medium: "md" };

/**
 * One revealed place, the same design for every place at a different size. It carries the vote only:
 * the place, the player, the points and how many 1st, 2nd and 3rd choices made them. Layout (a grid on wide
 * screens, one column on phones) is decided by the page that renders the list.
 */
export const PlaceCard = ({ row, fresh }) => {
  const size = sizeOf(row.place);
  return (
    <li className={`bd-res__item bd-place bd-place--${size} bd-place--${toneOf(row.place)}${row.place === 1 ? " bd-res__winner" : ""}${fresh ? " is-new" : ""}`}>
      <div className="bd-place__top">
        <span className="bd-place__number" aria-label={`Place ${row.place}`}>#{row.place}</span>
        {RIBBON[row.place] ? <span className="bd-place__ribbon">{RIBBON[row.place]}</span> : null}
      </div>
      <Avatar row={row} size={AVATAR_SIZE[size]} />
      <h3 className="bd-place__name">{row.player_name}</h3>
      <Points value={row.points} big />
      <VoteMedals row={row} />
    </li>
  );
};
