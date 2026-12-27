import { useEffect, useState } from "react";
import { CHOICES, CHOICE_LABELS, choiceOf, countdownTone, formatTimeLeft, isStatLeader, nomineeStatList, statRatio } from "../../utils/ballon-dor.js";

/** The six stats of a nominee, in the agreed order (matches won last). */
export const NomineeStats = ({ nominee, className = "" }) => (
  <dl className={`bd-stats ${className}`}>
    {nomineeStatList(nominee).map((stat) => (
      <div key={stat.key} className="bd-stats__item">
        <dt>{stat.label}</dt>
        <dd>{stat.format(nominee)}</dd>
      </div>
    ))}
  </dl>
);

const MEDALS = { 1: "🥇", 2: "🥈", 3: "🥉" };

const initials = (name) =>
  String(name ?? "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "?";

/** The nominee's initials in a round badge (these cards carry no photos). It takes the colour of the choice the nominee holds. */
export const Monogram = ({ name, held }) => (
  <span className={`bd-mono${held ? ` bd-mono--${held}` : ""}`} aria-hidden="true">
    {initials(name)}
  </span>
);

/**
 * The six stats as tiles: icon and label under a big number. With `leaders` (from statLeaders) each tile also
 * carries a bar and a tint that grow as the value gets close to the best nominee's, and the best value is marked.
 */
export const NomineeTiles = ({ nominee, leaders }) => {
  const stats = nomineeStatList(nominee);
  return (
  <dl className="bd-tiles">
    {stats.map((stat) => {
      const best = leaders ? isStatLeader(nominee, stat.key, leaders) : false;
      return (
        <div key={stat.key} className={`bd-tile${best ? " is-best" : ""}`} style={leaders ? { "--bd-r": statRatio(nominee, stat.key, leaders) } : undefined}>
          <dt>
            <span aria-hidden="true">{stat.icon}</span> {stat.label}
          </dt>
          <dd>
            {best ? <span className="bd-tile__star" aria-label="best of all nominees">★</span> : null}
            {stat.format(nominee)}
          </dd>
          {leaders ? <span className="bd-tile__bar" aria-hidden="true" /> : null}
        </div>
      );
    })}
  </dl>
  );
};

/** 1st / 2nd / 3rd buttons for one nominee. The one this nominee holds on the ballot is lit; pressing it again takes it back. */
export const PickButtons = ({ nominee, ballot, onPick, disabled }) => {
  const held = choiceOf(ballot, nominee.player_id);
  return (
    <div className="bd-pick" role="group" aria-label={`Pick ${nominee.player_name}`}>
      {CHOICES.map((choice) => (
        <button
          key={choice}
          type="button"
          className={`bd-pick__btn bd-pick__btn--${choice}${held === choice ? " is-held" : ""}`}
          aria-pressed={held === choice}
          disabled={disabled}
          onClick={() => onPick(choice, nominee.player_id)}
        >
          <span aria-hidden="true">{MEDALS[choice]}</span> {CHOICE_LABELS[choice]}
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

/**
 * Live countdown to the voting cut-off. `offset` is the database clock minus this device's clock, so the time
 * left matches what the database enforces. It calls `onElapsed` (keep it stable) once the time is up.
 */
export const VoteCountdown = ({ closesAt, offset = 0, onElapsed, compact = false }) => {
  const target = new Date(closesAt).getTime();
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    setNow(Date.now() + offset);
    const timer = window.setInterval(() => setNow(Date.now() + offset), 1000);
    return () => window.clearInterval(timer);
  }, [offset]);
  const left = target - now;
  const elapsed = left <= 0;
  useEffect(() => {
    if (elapsed) onElapsed?.();
  }, [elapsed, onElapsed]);
  if (!Number.isFinite(target)) return null;

  return (
    <div className={`bd-count bd-count--${elapsed ? "urgent" : countdownTone(left)}${compact ? " bd-count--compact" : ""}`} role="timer">
      <span className="bd-count__icon" aria-hidden="true">⏳</span>
      <div className="bd-count__body">
        <span className="bd-count__label">{elapsed ? "Voting has closed" : "Voting closes in"}</span>
        {elapsed ? null : <strong className="bd-count__time">{formatTimeLeft(left)}</strong>}
        <small className="bd-count__at">{new Date(closesAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</small>
      </div>
    </div>
  );
};

/** Shared top of the page: title, state, how it works and the privacy note. */
export const VoteHeader = ({ season, title, open, clockOffset = 0, onElapsed }) => {
  return (
    <header className="bd-head">
      <div className="bd-head__top">
        <h2 className="bd-head__title">{title}</h2>
        <span className={`bd-chip ${open ? "bd-chip--open" : "bd-chip--closed"}`}>{open ? "Voting open" : "Voting closed"}</span>
      </div>
      <p className="bd-head__text">
        {open
          ? `Pick your 1st, 2nd and 3rd choice for ${season.season_year}. Your 1st choice is worth ${season.points_first} points, your 2nd ${season.points_second} and your 3rd ${season.points_third}. You can vote for anyone, yourself included, and change your vote until voting closes.`
          : "Voting is closed. The nominees are listed below."}
      </p>
      {open && season.voting_closes_at ? <VoteCountdown closesAt={season.voting_closes_at} offset={clockOffset} onElapsed={onElapsed} /> : null}
      <p className="bd-head__note">Your vote is private from other members. An admin can see who voted for whom.</p>
    </header>
  );
};

/** One of the three ballot slots: the choice, who holds it (or a prompt), and a way to empty it. `showPoints` false (phones) leaves the points out so the name has the room. */
export const BallotSlot = ({ choice, nominee, points, onClear, editable, showPoints = true }) => (
  <li className={`bd-slot${nominee ? " is-filled" : ""}${showPoints ? "" : " bd-slot--compact"}`}>
    <span className={`bd-slot__rank bd-slot__rank--${choice}`}>{CHOICE_LABELS[choice]}</span>
    <span className="bd-slot__name">{nominee ? nominee.player_name : "Not picked yet"}</span>
    {showPoints ? <span className="bd-slot__points">{points} pts</span> : null}
    {editable && nominee ? (
      <button type="button" className="bd-slot__clear" onClick={() => onClear(choice)} aria-label={`Remove ${nominee.player_name} from your ${CHOICE_LABELS[choice]} choice`}>
        ✕
      </button>
    ) : null}
  </li>
);
