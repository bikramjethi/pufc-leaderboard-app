import { useState } from "react";
import { Select } from "../../ui/index.js";
import { fetchYearlyAwardCandidates, fetchYearlyAwardExclusions, setYearlyAwardExcluded } from "../../../services/supabase/yearlyAwards.js";
import { eligibilityLabel, everyPlayer, groupCandidates, groupExclusions } from "../../../utils/yearly-awards.js";

/** One name with a ✕ (take off this award's list) or ↩ (put back) button. */
const NameChip = ({ name, label, onClick, disabled, restore }) => (
  <span className={`ya-chip${restore ? " ya-chip--excluded" : ""}`}>
    {name}
    {onClick ? (
      <button type="button" className="ya-chip__btn" onClick={onClick} disabled={disabled} aria-label={label} title={label}>
        {restore ? "↩" : "✕"}
      </button>
    ) : null}
  </span>
);

/**
 * Admin: the names each award's dropdown will offer, so a missing or wrong player (for example a rookie who is
 * not one) is found before voting opens, and can be taken off one award's list (✕) or off every award. Members
 * never see themselves in their own list; an admin without a member login sees everyone. Taking a player off a list
 * after voting has opened also removes the votes that player got in that award.
 */
export const YearlyAwardsPreview = ({ season, awards }) => {
  const [lists, setLists] = useState(null);
  const [excluded, setExcluded] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [everyAward, setEveryAward] = useState("");
  const editable = season.status !== "published";

  const load = async () => {
    const [candidates, exclusions] = await Promise.all([fetchYearlyAwardCandidates(season.season_year), fetchYearlyAwardExclusions(season.season_year)]);
    setLists(groupCandidates(candidates));
    setExcluded(groupExclusions(exclusions));
  };

  const run = async (action, done = "") => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
      await load();
      setMessage(done);
    } catch (e) {
      setError(e?.message || "That did not work.");
    } finally {
      setBusy(false);
    }
  };

  const confirmed = (text, scope) => season.status === "draft" || window.confirm(`${text} Their votes in ${scope} are removed too. Continue?`);

  const toggle = (award, player, on) => {
    if (on && !confirmed(`Take ${player.player_name} off "${award.label}"?`, "that award")) return;
    run(() => setYearlyAwardExcluded(award.id, player.player_id, on), `${player.player_name} ${on ? "removed from" : "back in"} "${award.label}".`);
  };

  const players = everyPlayer(lists, excluded);
  const chosen = players.find((player) => String(player.player_id) === everyAward);
  const toRemove = chosen ? awards.filter((award) => (lists?.[award.id] ?? []).some((p) => p.player_id === chosen.player_id)) : [];
  const toRestore = chosen ? awards.filter((award) => (excluded[award.id] ?? []).some((p) => p.player_id === chosen.player_id)) : [];

  const everyAwardChange = (awardsToChange, on) => {
    if (on && !confirmed(`Take ${chosen.player_name} off every award list (${awardsToChange.length})?`, "those awards")) return;
    run(async () => {
      for (const award of awardsToChange) await setYearlyAwardExcluded(award.id, chosen.player_id, on);
    }, `${chosen.player_name} ${on ? "removed from" : "back in"} ${awardsToChange.length} award${awardsToChange.length === 1 ? "" : "s"}.`);
  };

  return (
    <section className="ballon-dor-admin__card">
      <h4>Who can be voted for</h4>
      <p className="player-admin-help">
        Check each award's list before opening voting. Most awards are open to everyone: the players on the {season.season_year} leaderboard and every login member.
        Goalkeepers are players whose card position is GK (else tagged GK on the leaderboard). Rookies are players whose first match for the club was in {season.season_year}.
        {editable ? " Click ✕ on a name to take that player off that award's list; ↩ puts them back. This is saved straight away." : " The season is published, so the lists are frozen."}
      </p>
      <div className="player-admin-toolbar">
        <button type="button" className="btn btn-secondary" onClick={() => run(() => Promise.resolve())} disabled={busy || awards.length === 0}>
          {busy ? "Loading..." : lists ? "🔄 Refresh" : "👀 Show the lists"}
        </button>
      </div>
      {error ? <p className="error-message">{error}</p> : null}
      {message ? <p className="info-message">{message}</p> : null}
      {lists ? (
        <>
          {editable ? (
            <div className="ya-admin__everyaward">
              <Select value={everyAward} onChange={(e) => setEveryAward(e.target.value)} disabled={busy} aria-label="Player to take off every award" size="sm">
                <option value="">Choose a player…</option>
                {players.map((player) => (
                  <option key={player.player_id} value={player.player_id}>
                    {player.player_name}
                  </option>
                ))}
              </Select>
              <button type="button" className="btn btn-secondary" disabled={busy || toRemove.length === 0} onClick={() => everyAwardChange(toRemove, true)}>
                Remove from all awards{chosen && toRemove.length > 0 ? ` (${toRemove.length})` : ""}
              </button>
              <button type="button" className="btn btn-secondary" disabled={busy || toRestore.length === 0} onClick={() => everyAwardChange(toRestore, false)}>
                Restore in all awards{chosen && toRestore.length > 0 ? ` (${toRestore.length})` : ""}
              </button>
            </div>
          ) : null}
          <div className="ya-admin__tally">
            {awards.map((award) => {
              const list = lists[award.id] ?? [];
              const out = excluded[award.id] ?? [];
              return (
                <div key={award.id} className="ya-admin__tally-card">
                  <strong>
                    {award.emoji} {award.label} ({list.length})
                  </strong>
                  <small className="ballon-dor-admin__muted"> {eligibilityLabel(award.eligibility)}</small>
                  <div className="ya-admin__names">
                    {list.length === 0 ? "Nobody yet" : null}
                    {list.map((player) => (
                      <NameChip key={player.player_id} name={player.player_name} label={`Take ${player.player_name} off ${award.label}`} disabled={busy} onClick={editable ? () => toggle(award, player, true) : null} />
                    ))}
                  </div>
                  {out.length > 0 ? (
                    <div className="ya-admin__names ya-admin__names--excluded">
                      <small className="ballon-dor-admin__muted">Taken off ({out.length}): </small>
                      {out.map((player) => (
                        <NameChip key={player.player_id} restore name={player.player_name} label={`Put ${player.player_name} back in ${award.label}`} disabled={busy} onClick={editable ? () => toggle(award, player, false) : null} />
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </>
      ) : null}
    </section>
  );
};
