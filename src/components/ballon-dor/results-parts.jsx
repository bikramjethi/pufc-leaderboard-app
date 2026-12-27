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

/** "1st ×4 · 2nd ×2 · 3rd ×1": how the points were made. */
export const VoteChips = ({ row }) => (
  <span className="bd-chips" aria-label="Votes received">
    <span className="bd-chips__chip bd-chips__chip--1">1st ×{row.first_votes}</span>
    <span className="bd-chips__chip bd-chips__chip--2">2nd ×{row.second_votes}</span>
    <span className="bd-chips__chip bd-chips__chip--3">3rd ×{row.third_votes}</span>
  </span>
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
