import { CHOICES, CHOICE_LABELS, NOMINEE_STATS, choiceOf } from "../../utils/ballon-dor.js";

/** The six stats of a nominee, in the agreed order (matches won last). */
export const NomineeStats = ({ nominee, className = "" }) => (
  <dl className={`bd-stats ${className}`}>
    {NOMINEE_STATS.map((stat) => (
      <div key={stat.key} className="bd-stats__item">
        <dt>{stat.label}</dt>
        <dd>{stat.format(nominee)}</dd>
      </div>
    ))}
  </dl>
);

/** 1st / 2nd / 3rd buttons for one nominee. The one this nominee holds on the ballot is lit; pressing it again takes it back. */
export const PickButtons = ({ nominee, ballot, onPick, disabled }) => {
  const held = choiceOf(ballot, nominee.player_id);
  return (
    <div className="bd-pick" role="group" aria-label={`Pick ${nominee.player_name}`}>
      {CHOICES.map((choice) => (
        <button
          key={choice}
          type="button"
          className={`bd-pick__btn${held === choice ? " is-held" : ""}`}
          aria-pressed={held === choice}
          disabled={disabled}
          onClick={() => onPick(choice, nominee.player_id)}
        >
          {CHOICE_LABELS[choice]}
        </button>
      ))}
    </div>
  );
};

export const HeldBadge = ({ nominee, ballot }) => {
  const held = choiceOf(ballot, nominee.player_id);
  return held ? <span className={`bd-held bd-held--${held}`}>{CHOICE_LABELS[held]} choice</span> : null;
};

export const SearchBox = ({ query, onQuery, count, total }) => (
  <label className="bd-search">
    <span className="bd-search__label">Find a player</span>
    <input type="search" value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Type a name" />
    {query ? <small>{count} of {total} shown</small> : null}
  </label>
);

/** Shared top of the page: title, state, how it works and the privacy note. */
export const VoteHeader = ({ season, title, open }) => {
  const closesAt = open && season.voting_closes_at ? new Date(season.voting_closes_at) : null;
  return (
    <header className="bd-head">
      <div className="bd-head__top">
        <h2 className="bd-head__title">{title}</h2>
        <span className={`bd-chip ${open ? "bd-chip--open" : "bd-chip--closed"}`}>{open ? "Voting open" : "Voting closed"}</span>
      </div>
      <p className="bd-head__text">
        {open
          ? `Pick your 1st, 2nd and 3rd choice for ${season.season_year}. Your 1st choice is worth ${season.points_first} points, your 2nd ${season.points_second} and your 3rd ${season.points_third}. You can vote for anyone, yourself included, and change your vote until voting closes${closesAt ? ` on ${closesAt.toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}` : ""}.`
          : "Voting is closed. The nominees are listed below."}
      </p>
      <p className="bd-head__note">Your vote is private from other members. An admin can see who voted for whom.</p>
    </header>
  );
};

/** One of the three ballot slots: the choice, who holds it (or a prompt), and a way to empty it. */
export const BallotSlot = ({ choice, nominee, points, onClear, editable }) => (
  <li className={`bd-slot${nominee ? " is-filled" : ""}`}>
    <span className={`bd-slot__rank bd-slot__rank--${choice}`}>{CHOICE_LABELS[choice]}</span>
    <span className="bd-slot__name">{nominee ? nominee.player_name : "Not picked yet"}</span>
    <span className="bd-slot__points">{points} pts</span>
    {editable && nominee ? (
      <button type="button" className="bd-slot__clear" onClick={() => onClear(choice)} aria-label={`Remove ${nominee.player_name} from your ${CHOICE_LABELS[choice]} choice`}>
        ✕
      </button>
    ) : null}
  </li>
);
