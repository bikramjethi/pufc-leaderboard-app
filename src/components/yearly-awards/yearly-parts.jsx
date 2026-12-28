import { Select } from "../ui/index.js";
import { bracketText, pickedCount } from "../../utils/yearly-awards.js";
import { VoteCountdown } from "../ballon-dor/ballot-parts.jsx";

/** One award on the ballot: emoji, name, the bracket line and a dropdown of the people who can be picked. */
export const AwardPicker = ({ award, candidates, value, onChange, disabled }) => {
  const bracket = bracketText(award.description);
  return (
    <div className="ya-award">
      <div className="ya-award__head">
        <span className="ya-award__emoji" aria-hidden="true">{award.emoji}</span>
        <div className="ya-award__titles">
          <strong className="ya-award__label">{award.label}</strong>
          {bracket ? <small className="ya-award__bracket">{bracket}</small> : null}
        </div>
      </div>
      <Select value={value ?? ""} onChange={(e) => onChange(award.id, e.target.value === "" ? null : Number(e.target.value))} disabled={disabled} aria-label={`Your pick for ${award.label}`}>
        <option value="">{candidates.length === 0 ? "No one to pick" : "No pick"}</option>
        {candidates.map((player) => (
          <option key={player.player_id} value={player.player_id}>
            {player.player_name}
          </option>
        ))}
      </Select>
    </div>
  );
};

/** Title, state chip, how it works and the countdown to the cut-off. Shared by both layouts. */
export const YearlyHeader = ({ title, open, closesAt, clockOffset, onElapsed, children }) => (
  <header className="ya-head">
    <div className="ya-head__top">
      <h2 className="ya-head__title">{title}</h2>
      <span className={`bd-chip ${open ? "bd-chip--open" : "bd-chip--closed"}`}>{open ? "Voting open" : "Voting closed"}</span>
    </div>
    <p className="ya-head__text">
      {open
        ? "Pick one player for each award you want to vote on. You can leave any award blank, you cannot vote for yourself, and you can change your votes until voting closes."
        : "Voting is closed. The winners will be announced here."}
    </p>
    {open && closesAt ? <VoteCountdown closesAt={closesAt} offset={clockOffset} onElapsed={onElapsed} /> : null}
    <p className="ya-head__note">Your votes are private from other members. An admin can see who voted for whom.</p>
    {children}
  </header>
);

/** "Submit my votes" with how many awards have a pick, and a note once saved. */
export const SubmitRow = ({ vote, compact = false }) => {
  const { ballot, awards, dirty, busy, canVote, onSubmit, notice, error, onReset } = vote;
  const picked = pickedCount(ballot);
  const label = busy ? "Saving..." : !dirty ? (picked > 0 ? "Votes saved ✓" : "Pick someone to vote") : "Submit my votes";
  return (
    <div className={`ya-submit${compact ? " ya-submit--compact" : ""}`}>
      <span className="ya-submit__count">
        {picked} of {awards.length} picked
      </span>
      <div className="ya-submit__actions">
        {dirty ? (
          <button type="button" className="btn btn-secondary" onClick={onReset} disabled={busy}>
            Undo changes
          </button>
        ) : null}
        <button type="button" className="btn btn-primary" onClick={onSubmit} disabled={!canVote || busy || !dirty}>
          {label}
        </button>
      </div>
      {notice ? <p className="info-message ya-submit__msg">{notice}</p> : null}
      {error ? <p className="error-message ya-submit__msg">{error}</p> : null}
    </div>
  );
};
