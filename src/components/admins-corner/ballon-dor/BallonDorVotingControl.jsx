import { useEffect, useState } from "react";
import { setBallonDorStatus } from "../../../services/supabase/ballonDor.js";
import { STATUS_ACTIONS, cutoffPassed, formatCountdown } from "../../../utils/ballon-dor.js";

const STOP = STATUS_ACTIONS.voting.find((action) => action.to === "closed");

/**
 * Shown above every Ballon d'Or sub-tab while voting is open: the cut-off (if one is set) and the Stop
 * voting button. Stopping locks the ballots: the database refuses any vote after it, and also after
 * the cut-off passes even if nobody presses the button.
 */
export const BallonDorVotingControl = ({ season, onChanged }) => {
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const hasCutoff = Boolean(season.voting_closes_at);
  const closesAt = hasCutoff ? new Date(season.voting_closes_at) : null;

  useEffect(() => {
    if (!hasCutoff) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasCutoff]);

  if (season.status !== "voting") return null;
  const passed = cutoffPassed(season, now);

  const stop = async () => {
    if (!window.confirm(STOP.confirm)) return;
    setBusy(true);
    setError("");
    try {
      await setBallonDorStatus(season.season_year, "closed");
      onChanged();
    } catch (e) {
      setError(e?.message || "Could not stop voting.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={`ballon-dor-admin__card ballon-dor-admin__voting${passed ? " is-passed" : ""}`}>
      <div>
        <strong>{passed ? "Cut-off passed: votes are no longer accepted." : "Voting is open."}</strong>
        <p className="player-admin-help">
          {passed
            ? "Press Stop voting to lock the results and open the Ceremony tab."
            : closesAt
              ? `Closes automatically ${closesAt.toLocaleString()} (in ${formatCountdown(closesAt.getTime() - now)}). You can also stop it earlier.`
              : "No cut-off time is set, so it stays open until you stop it. You can set one in Configuration."}
        </p>
        {error ? <p className="error-message">{error}</p> : null}
      </div>
      <button type="button" className="btn btn-primary" onClick={stop} disabled={busy}>
        {busy ? "Stopping..." : "⏹ Stop voting"}
      </button>
    </section>
  );
};
