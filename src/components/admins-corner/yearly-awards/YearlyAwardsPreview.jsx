import { useState } from "react";
import { fetchYearlyAwardCandidates } from "../../../services/supabase/yearlyAwards.js";
import { eligibilityLabel, groupCandidates } from "../../../utils/yearly-awards.js";

/**
 * Admin: the names each award's dropdown will offer, so a missing or wrong player (for example someone with no
 * position, or a rookie who is not one) is found before voting opens. Members never see themselves in their own
 * list; an admin without a member login sees everyone.
 */
export const YearlyAwardsPreview = ({ season, awards }) => {
  const [lists, setLists] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    setBusy(true);
    setError("");
    try {
      setLists(groupCandidates(await fetchYearlyAwardCandidates(season.season_year)));
    } catch (e) {
      setError(e?.message || "Could not load the candidates.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="ballon-dor-admin__card">
      <h4>Who can be voted for</h4>
      <p className="player-admin-help">
        Check each award's list before opening voting. Most awards are open to everyone: the players on the {season.season_year} leaderboard and every login member.
        Goalkeepers are players whose card position is GK (else tagged GK on the leaderboard). Rookies are players whose first match for the club was in {season.season_year}.
      </p>
      <div className="player-admin-toolbar">
        <button type="button" className="btn btn-secondary" onClick={load} disabled={busy || awards.length === 0}>
          {busy ? "Loading..." : lists ? "🔄 Refresh" : "👀 Show the lists"}
        </button>
      </div>
      {error ? <p className="error-message">{error}</p> : null}
      {lists ? (
        <div className="ya-admin__tally">
          {awards.map((award) => {
            const players = lists[award.id] ?? [];
            return (
              <div key={award.id} className="ya-admin__tally-card">
                <strong>
                  {award.emoji} {award.label} ({players.length})
                </strong>
                <small className="ballon-dor-admin__muted"> {eligibilityLabel(award.eligibility)}</small>
                <p className="ya-admin__names">{players.length === 0 ? "Nobody yet" : players.map((player) => player.player_name).join(", ")}</p>
              </div>
            );
          })}
        </div>
      ) : null}
    </section>
  );
};
