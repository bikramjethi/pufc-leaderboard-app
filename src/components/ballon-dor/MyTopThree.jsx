import { CHOICES, CHOICE_LABELS } from "../../utils/ballon-dor.js";
import { NomineeStats, VoteCountdown } from "./ballot-parts.jsx";

const MEDAL = { 1: "🥇", 2: "🥈", 3: "🥉" };

const PRIVACY = "Only you can see this. Other members never see your picks, or how the points stand, until the admins release the results. An admin can see who voted for whom.";

/** Desktop: a podium, 2nd on the left, 1st in the middle (tallest), 3rd on the right. */
const Podium = ({ picks }) => (
  <ol className="bd-podium">
    {[2, 1, 3].map((choice) => {
      const pick = picks[choice];
      return (
        <li key={choice} className={`bd-podium__place bd-podium__place--${choice}`}>
          <div className="bd-podium__card">
            <span className="bd-podium__medal" aria-hidden="true">{MEDAL[choice]}</span>
            <span className="bd-podium__rank">{CHOICE_LABELS[choice]} choice</span>
            <h3 className="bd-podium__name">{pick.nominee.player_name}</h3>
            <span className="bd-podium__points">{pick.points} points from you</span>
            <NomineeStats nominee={pick.nominee} className="bd-stats--compact" />
          </div>
          <div className="bd-podium__step" aria-hidden="true">{choice}</div>
        </li>
      );
    })}
  </ol>
);

/** Phones: three stacked cards, 1st on top. */
const Stack = ({ picks }) => (
  <ol className="bd-stack">
    {CHOICES.map((choice) => (
      <li key={choice} className={`bd-stack__card bd-stack__card--${choice}`}>
        <span className="bd-stack__medal" aria-hidden="true">{MEDAL[choice]}</span>
        <div className="bd-stack__text">
          <span className="bd-stack__rank">{CHOICE_LABELS[choice]} choice</span>
          <h3 className="bd-stack__name">{picks[choice].nominee.player_name}</h3>
        </div>
        <span className="bd-stack__points">{picks[choice].points}<small>pts</small></span>
      </li>
    ))}
  </ol>
);

/**
 * "Your top three": what the member voted, shown after they have voted (and for good once voting closes).
 * `picks` is { 1: { nominee, points }, 2: ..., 3: ... }. Private to the member: it is built only from the
 * member's own saved ballot, and says so.
 */
export const MyTopThree = ({ title, year, picks, isMobile, canChange, onChange, notice, closesAt, clockOffset, onElapsed }) => (
  <div className={`bd-vote bd-vote--summary ${isMobile ? "bd-vote--mobile" : "bd-vote--desktop"}`}>
    <header className="bd-hero">
      <span className="bd-hero__eyebrow">{title}</span>
      <h2 className="bd-hero__title">Your top three for {year}</h2>
      {notice ? <p className="bd-ballot__notice">{notice}</p> : <p className="bd-hero__text">Thanks for voting. Here is what you chose.</p>}
    </header>

    {isMobile ? <Stack picks={picks} /> : <Podium picks={picks} />}

    <div className="bd-summary__foot">
      <p className="bd-head__note">{PRIVACY}</p>
      {canChange ? (
        <>
          {closesAt ? <VoteCountdown closesAt={closesAt} offset={clockOffset} onElapsed={onElapsed} compact /> : null}
          <button type="button" className="btn btn-secondary" onClick={onChange}>
            ✏️ Change my vote
          </button>
        </>
      ) : (
        <p className="bd-head__note">Voting is closed. The results will be announced soon.</p>
      )}
    </div>
  </div>
);
