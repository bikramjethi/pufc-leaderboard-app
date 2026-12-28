import { useEffect, useState } from "react";
import { setYearlyAwardStatus } from "../../../services/supabase/yearlyAwards.js";
import { cutoffPassed, formatCountdown } from "../../../utils/ballon-dor.js";
import { YEARLY_STATUS_ACTIONS, YEARLY_STATUS_LABELS } from "../../../utils/yearly-awards.js";

/**
 * Shown above the Yearly Awards sub-tabs: where the season is (draft, voting, closed, published), the
 * cut-off and its countdown while voting is open, and the buttons that move it along. Stopping voting
 * locks the ballots: the database refuses any vote after it, and after the cut-off passes on its own.
 */
export const YearlyAwardsStatus = ({ season, awardCount, onChanged }) => {
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const hasCutoff = Boolean(season.voting_closes_at);
  const closesAt = hasCutoff ? new Date(season.voting_closes_at) : null;

  useEffect(() => {
    if (!hasCutoff || season.status !== "voting") return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasCutoff, season.status]);

  const passed = cutoffPassed(season, now);
  const actions = YEARLY_STATUS_ACTIONS[season.status] ?? [];

  const change = async (action) => {
    if (action.confirm && !window.confirm(action.confirm)) return;
    setBusy(true);
    setError("");
    try {
      await setYearlyAwardStatus(season.season_year, action.to);
      onChanged();
    } catch (e) {
      setError(e?.message || "That did not work.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={`ballon-dor-admin__card ballon-dor-admin__voting${passed ? " is-passed" : ""}`}>
      <div>
        <p>
          <span className={`ballon-dor-admin__status ballon-dor-admin__status--${season.status === "published" ? "final" : season.status}`}>
            {YEARLY_STATUS_LABELS[season.status] ?? season.status}
          </span>
        </p>
        <p className="player-admin-help">
          {season.status === "draft"
            ? `Set up the awards below (${awardCount} so far), then open voting. Members see nothing until then.`
            : season.status === "voting"
              ? passed
                ? "Cut-off passed: votes are no longer accepted. Press Stop voting to close it."
                : closesAt
                  ? `Closes automatically ${closesAt.toLocaleString()} (in ${formatCountdown(closesAt.getTime() - now)}). You can also stop it earlier.`
                  : "No cut-off time is set, so it stays open until you stop it. You can set one in Setup."
              : season.status === "closed"
                ? "Voting is closed. Check Monitoring, then publish the winners (or reopen voting)."
                : "The winners are public and the season is frozen. Unpublish to change anything."}
        </p>
        {error ? <p className="error-message">{error}</p> : null}
      </div>
      {actions.length > 0 ? (
        <div className="player-admin-toolbar">
          {actions.map((action) => (
            <button key={action.to} type="button" className={`btn ${action.primary ? "btn-primary" : "btn-secondary"}`} onClick={() => change(action)} disabled={busy}>
              {action.label}
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
};
