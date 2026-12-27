import { useCallback, useEffect, useState } from "react";
import {
  fetchBallonDorStandings,
  revealBallonDorNow,
  scheduleBallonDorReveals,
  setBallonDorReveal,
  setBallonDorStatus,
} from "../../../services/supabase/ballonDor.js";
import {
  STATUS_LABELS,
  formatCountdown,
  fromLocalInput,
  revealState,
  toLocalInput,
  unresolvedTies,
} from "../../../utils/ballon-dor.js";

/** How often the standings are re-read while this tab is open. */
const REFRESH_MS = 10_000;

const STATE_LABEL = { hidden: "Hidden", scheduled: "Scheduled", revealed: "Revealed" };

const PlaceRow = ({ row, now, busy, onRevealNow, onSetTime, onHide }) => {
  const [value, setValue] = useState(toLocalInput(row.reveal_at));
  const state = revealState(row, now);
  const iso = fromLocalInput(value);
  const unchanged = iso === (row.reveal_at ? new Date(row.reveal_at).toISOString() : null);
  return (
    <tr className={`ballon-dor-admin__place ballon-dor-admin__place--${state}`}>
      <td><strong>#{row.place}</strong></td>
      <td>{row.player_name}</td>
      <td>{row.points}</td>
      <td>
        <span className={`ballon-dor-admin__state ballon-dor-admin__state--${state}`}>{STATE_LABEL[state]}</span>
        {state === "scheduled" ? <span className="player-admin-help"> in {formatCountdown(new Date(row.reveal_at).getTime() - now)}</span> : null}
      </td>
      <td>
        <input type="datetime-local" value={value} onChange={(e) => setValue(e.target.value)} aria-label={`Reveal time for place ${row.place}`} />{" "}
        <button type="button" className="btn btn-secondary" disabled={busy || !iso || unchanged} onClick={() => onSetTime(row.place, iso)}>Set time</button>
      </td>
      <td>
        <button type="button" className="btn btn-primary" disabled={busy || state === "revealed"} onClick={() => onRevealNow(row.place)}>Reveal now</button>{" "}
        <button type="button" className="btn btn-secondary" disabled={busy || state === "hidden"} onClick={() => onHide(row.place)}>Hide</button>
      </td>
    </tr>
  );
};

/**
 * Admin > Ballon d'Or > Ceremony (only once voting has closed): start the reveal, schedule or trigger each
 * place (the last place first, the winner last), and publish the final result. Reveal times are judged by
 * the database clock, so nothing has to stay open on this screen.
 */
export const BallonDorCeremony = ({ season, onChanged }) => {
  const year = season.season_year;
  const [standings, setStandings] = useState([]);
  const [now, setNow] = useState(() => Date.now());
  const [startAt, setStartAt] = useState("");
  const [gapMinutes, setGapMinutes] = useState("5");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ kind: "", text: "" });

  const load = useCallback(async () => {
    try {
      setStandings(await fetchBallonDorStandings(year));
    } catch (e) {
      setMessage({ kind: "error", text: e?.message || "Could not load the standings." });
    }
  }, [year]);

  useEffect(() => {
    load();
    const refresh = setInterval(load, REFRESH_MS);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(refresh);
      clearInterval(tick);
    };
  }, [load]);

  const run = async (action, done) => {
    setBusy(true);
    setMessage({ kind: "", text: "" });
    try {
      await action();
      await load();
      if (done) setMessage({ kind: "info", text: done });
      return true;
    } catch (e) {
      setMessage({ kind: "error", text: e?.message || "That did not work." });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (to, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    const ok = await run(() => setBallonDorStatus(year, to), `Status is now "${STATUS_LABELS[to]}".`);
    if (ok) onChanged();
  };

  // The last place is revealed first, so the table runs from the last published place up to the winner.
  const rows = standings.filter((row) => row.published).sort((a, b) => b.place - a.place);
  const anyRevealed = rows.some((row) => revealState(row, now) === "revealed");
  const ties = unresolvedTies(standings);
  const live = season.status === "revealing";

  const schedule = () => {
    const start = fromLocalInput(startAt);
    const gap = Math.round(Number(gapMinutes) * 60);
    if (!start) return setMessage({ kind: "error", text: "Pick a start time first." });
    if (!Number.isFinite(gap) || gap < 0) return setMessage({ kind: "error", text: "The gap must be 0 minutes or more." });
    if (anyRevealed && !window.confirm("Some places are already revealed. Scheduling replaces every reveal time, so those places will be hidden again or moved. Continue?")) return undefined;
    return run(() => scheduleBallonDorReveals(year, start, gap), `Scheduled ${rows.length} places, ${gapMinutes} minute(s) apart.`);
  };

  return (
    <div className="ballon-dor-admin__sections">
      <section className="ballon-dor-admin__card">
        <h4>Ceremony</h4>
        <p>
          <span className={`ballon-dor-admin__status ballon-dor-admin__status--${season.status}`}>{STATUS_LABELS[season.status]}</span>
        </p>
        <div className="player-admin-toolbar">
          {season.status === "closed" ? (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => changeStatus("revealing", "Start the ceremony? Places appear on the results page as their reveal times pass. Points, places and tie-breaks are locked from now on.")}>
              🎬 Start the ceremony
            </button>
          ) : null}
          {season.status === "revealing" ? (
            <>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => changeStatus("final", "Publish the final result? Every published place becomes visible and the winners go to Annual Awards and the Ballon d'Or badge.")}>
                🏆 Publish the final result
              </button>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => changeStatus("closed", "Stop the ceremony and hide every place again?")}>
                Hide everything and stop
              </button>
            </>
          ) : null}
          {season.status === "final" ? (
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => changeStatus("revealing", "Take the final result back to the live reveal? Places go back to their own reveal times.")}>
              Back to the live reveal
            </button>
          ) : null}
        </div>
        <p className="player-admin-help">
          {season.status === "closed"
            ? "Voting is closed. Prepare the schedule below, then start the ceremony. Nothing is visible to members until then."
            : live
              ? "Live: a place appears on the results page the moment its time passes (or when you press Reveal now). Points, places and tie-breaks are locked."
              : "The final result is public. All published places are visible."}
        </p>
        {ties.length > 0 ? (
          <p className="error-message">
            {ties.length} published place{ties.length === 1 ? " is" : "s are"} still tied ({ties.map((row) => row.player_name).join(", ")}). Settle it in Monitoring before the ceremony.
            Once the reveal starts it cannot be changed.
          </p>
        ) : null}
      </section>

      <section className="ballon-dor-admin__card">
        <h4>Schedule the whole reveal</h4>
        <p className="player-admin-help">
          Pick when the last place appears and how long to wait between places. The winner comes last. You can still change any single time below.
        </p>
        <div className="ballon-dor-admin__grid">
          <label className="ballon-dor-admin__field">
            <span>Start time (your time zone)</span>
            <input type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
          </label>
          <label className="ballon-dor-admin__field">
            <span>Minutes between places</span>
            <input type="number" min="0" step="0.5" value={gapMinutes} onChange={(e) => setGapMinutes(e.target.value)} />
            <small>For example 5 or 7. 0 reveals them all at once.</small>
          </label>
        </div>
        <div className="player-admin-toolbar">
          <button type="button" className="btn btn-secondary" disabled={busy || rows.length === 0} onClick={schedule}>
            🗓️ Schedule all {rows.length} places
          </button>
        </div>
      </section>

      <section className="ballon-dor-admin__card">
        <h4>Reveal order (last place first)</h4>
        {rows.length === 0 ? (
          <p className="player-admin-help">Nothing to reveal yet.</p>
        ) : (
          <div className="player-admin-table-wrap">
            <table className="player-admin-table">
              <thead>
                <tr>
                  <th>Place</th>
                  <th>Player</th>
                  <th>Points</th>
                  <th>State</th>
                  <th>Reveal time</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <PlaceRow
                    key={`${row.place}-${row.reveal_at ?? "none"}`}
                    row={row}
                    now={now}
                    busy={busy}
                    onRevealNow={(place) => run(() => revealBallonDorNow(year, place), `Place #${place} revealed.`)}
                    onSetTime={(place, iso) => run(() => setBallonDorReveal(year, place, iso), `Place #${place} scheduled.`)}
                    onHide={(place) => run(() => setBallonDorReveal(year, place, null), `Place #${place} hidden.`)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="player-admin-help">Times only take effect while the status is "Revealing". Only admins see player names on this screen.</p>
      </section>

      {message.text ? <div className={message.kind === "error" ? "error-message" : "info-message"}>{message.text}</div> : null}
    </div>
  );
};
