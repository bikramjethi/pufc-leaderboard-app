import { Select } from "../ui/index.js";
import { formatWhen } from "../../utils/feed.js";
import { matchLabel } from "../../utils/lineup.js";
import "./LineupMatchBar.css";

/**
 * The part of Create Lineup that ties the lineup to an upcoming match: pick the match, see who saved
 * the lineup and when, and save it. `matchLineup` is the result of useMatchLineup. Renders nothing
 * when the app runs without Supabase.
 */
export const LineupMatchBar = ({ matchLineup, isMember, isStaff, dirty, empty, warnings, blocker = "", onSave }) => {
  const { status, error, matches, lineups, matchId, lineup, locked, canSave, saving, notice, actionError, selectMatch, clear } = matchLineup;
  if (status === "off") return null;
  if (status === "loading") return <p className="lineup-match__note" role="status">Loading the upcoming matches…</p>;
  if (status === "error") return <p className="lineup-match__error" role="alert">{error}</p>;
  if (matches.length === 0) return <p className="lineup-match__note">No upcoming match is scheduled yet.</p>;

  const optionText = (match) =>
    `${matchLabel(match)}${match.isTournament ? " · Tournament" : ""}${lineups[match.id] ? " · lineup saved" : ""}`;

  return (
    <section className="lineup-match" aria-label="Lineup for a match">
      <label className="lineup-match__label" htmlFor="lineup-match-select">Match</label>
      <Select id="lineup-match-select" value={matchId} onChange={(e) => selectMatch(e.target.value)} className="color-select" aria-label="Match">
        {matches.map((match) => (
          <option key={match.id} value={match.id}>{optionText(match)}</option>
        ))}
      </Select>

      <p className="lineup-match__note">
        {lineup
          ? `Saved lineup, last edited by ${lineup.editorName ?? "PUFC admin"} ${formatWhen(lineup.updatedAt)}.`
          : "No lineup saved for this match yet."}{" "}
        Provisional: teams can change until the game is played.
      </p>

      {locked ? <p className="lineup-match__note">Match day is over, so this lineup is locked. An admin can still change it.</p> : null}
      {!locked && !isMember && !isStaff ? <p className="lineup-match__note">Log in as a member to save a lineup for this match. You can still try changes here.</p> : null}

      {warnings.length > 0 ? (
        <ul className="lineup-match__warnings">
          {warnings.map((text) => (
            <li key={text}>⚠️ {text}</li>
          ))}
        </ul>
      ) : null}

      {canSave && blocker ? <p className="lineup-match__error">{blocker}</p> : null}

      {canSave ? (
        <div className="lineup-match__actions">
          <button type="button" className="lineup-match__save" onClick={onSave} disabled={saving || !dirty || empty || Boolean(blocker)}>
            {saving ? "Saving…" : lineup ? "Save changes" : "Save lineup"}
          </button>
          {dirty && !empty ? <span className="lineup-match__dirty">Unsaved changes</span> : null}
          {isStaff && lineup ? (
            <button
              type="button"
              className="lineup-match__remove"
              disabled={saving}
              onClick={() => {
                if (window.confirm("Remove the saved lineup for this match?")) clear();
              }}
            >
              Remove saved lineup
            </button>
          ) : null}
        </div>
      ) : null}

      {notice ? <p className="lineup-match__ok" role="status">{notice}</p> : null}
      {actionError ? <p className="lineup-match__error" role="alert">{actionError}</p> : null}
    </section>
  );
};
