import { getPlayerPhotoUrl } from "../../services/supabase/data";
import { photoFromRow } from "../../utils/member-profile.js";
import { getPlayerImage } from "../../utils/playerImages";

/** The member's profile photo, else the built-in picture for the player. */
export const Avatar = ({ row, size = "md" }) => {
  const url = getPlayerPhotoUrl(photoFromRow(row)) || getPlayerImage(row.player_name);
  return (
    <span className={`bd-avatar bd-avatar--${size}`}>
      {url ? <img src={url} alt="" loading="lazy" /> : <span aria-hidden="true">{row.player_name.slice(0, 1)}</span>}
    </span>
  );
};

const MEDAL_TILES = [
  { key: "first_votes", slot: 1, icon: "🥇", label: "1st choice" },
  { key: "second_votes", slot: 2, icon: "🥈", label: "2nd choice" },
  { key: "third_votes", slot: 3, icon: "🥉", label: "3rd choice" },
];

/** How the points were made: one gold, silver and bronze tile with the number of 1st, 2nd and 3rd choices. */
export const VoteMedals = ({ row }) => (
  <ul className="bd-medals" aria-label="Votes received">
    {MEDAL_TILES.map((tile) => (
      <li key={tile.key} className={`bd-medals__tile bd-medals__tile--${tile.slot}`}>
        <span className="bd-medals__icon" aria-hidden="true">{tile.icon}</span>
        <strong className="bd-medals__count">{row[tile.key]}</strong>
        <small className="bd-medals__label">{tile.label}</small>
      </li>
    ))}
  </ul>
);

export const Points = ({ value, big = false }) => (
  <span className={`bd-points${big ? " bd-points--big" : ""}`}>
    {value}
    <small>pts</small>
  </span>
);

/** Places still to come, as numbered mystery slots, the next one to be revealed first. */
export const HiddenSlots = ({ hidden }) =>
  hidden.length === 0 ? null : (
    <section className="bd-hidden" aria-label="Places still to be revealed">
      <p className="bd-hidden__text">
        {hidden.length === 1 ? "One place still to be revealed" : `${hidden.length} places still to be revealed`}
      </p>
      <ul className="bd-hidden__slots">
        {hidden.map((place, index) => (
          <li key={place} className={`bd-hidden__slot${index === 0 ? " is-next" : ""}`}>
            <span>#{place}</span>
            <strong>?</strong>
          </li>
        ))}
      </ul>
    </section>
  );

export const ResultsHero = ({ season, title, status, complete }) => {
  const live = status === "revealing" && !complete;
  const lines = {
    voting: "Voting is still open. The results will be revealed here, live, once it closes.",
    closed: "Voting has closed. Keep this page open: the places appear here live during the ceremony.",
    revealing: complete ? "The votes are in. Here is the final table." : "Live from the ceremony. Places appear here as they are announced.",
    final: "The votes are in. Here is the final table.",
  };
  return (
    <header className={`bd-res__hero${live ? " is-live" : ""}`}>
      <span className="bd-res__eyebrow">{live ? <><span className="bd-res__dot" aria-hidden="true" /> Live</> : `Season ${season.season_year}`}</span>
      <h2 className="bd-res__title">{title}</h2>
      <p className="bd-res__text">{lines[status] ?? lines.closed}</p>
    </header>
  );
};
