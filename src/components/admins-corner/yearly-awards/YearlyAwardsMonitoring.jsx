import { useCallback, useEffect, useMemo, useState } from "react";
import { clearYearlyAwardVotes, fetchYearlyAwardBallots, fetchYearlyAwardResultsPreview, fetchYearlyAwardTally, fetchYearlyAwardTurnout } from "../../../services/supabase/yearlyAwards.js";
import { bracketText, groupResults, sortTurnout, tallyByAward, turnoutSummary, votersByNominee } from "../../../utils/yearly-awards.js";
import { YearlyResults } from "../../yearly-awards/YearlyResults.jsx";
import "../../ballon-dor/BallonDorVote.css";
import "../../ballon-dor/BallonDorResults.css";
import "../../yearly-awards/YearlyAwards.css";

/** How often the tally and turnout are re-read while this tab is open. */
const REFRESH_MS = 15_000;

const Turnout = ({ turnout }) => {
  const { voted, total } = turnoutSummary(turnout);
  const rows = useMemo(() => sortTurnout(turnout), [turnout]);
  return (
    <section className="ballon-dor-admin__card">
      <h4>Turnout: {voted} of {total} members have voted</h4>
      <div className="player-admin-table-wrap">
        <table className="player-admin-table">
          <thead>
            <tr>
              <th>Member</th>
              <th>Awards picked</th>
              <th>Voted at</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.voter_player_id}>
                <td>{row.voter_name}</td>
                <td>{row.awards_voted > 0 ? row.awards_voted : <span className="ballon-dor-admin__muted">Not voted yet</span>}</td>
                <td>{row.voted_at ? new Date(row.voted_at).toLocaleString() : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};

const Tally = ({ awards, tally, ballots }) => {
  const byAward = useMemo(() => tallyByAward(tally), [tally]);
  const voters = useMemo(() => votersByNominee(ballots), [ballots]);
  return (
    <section className="ballon-dor-admin__card">
      <h4>Votes so far</h4>
      <p className="player-admin-help">Counted from the votes cast so far, with who gave each vote. Players level on votes share a place and are joint winners if it stays that way.</p>
      <div className="ya-admin__tally">
        {awards.map((award) => {
          const rows = byAward[award.id] ?? [];
          const bracket = bracketText(award.description);
          return (
            <div key={award.id} className="ya-admin__tally-card">
              <strong>
                {award.emoji} {award.label}
              </strong>
              {bracket ? <small className="ballon-dor-admin__muted"> {bracket}</small> : null}
              {rows.length === 0 ? (
                <p className="ballon-dor-admin__muted">No votes yet</p>
              ) : (
                <ol className="ya-admin__tally-list">
                  {rows.map((row) => (
                    <li key={row.player_id} className={row.place === 1 ? "is-leading" : ""}>
                      <span>
                        #{row.place} {row.player_name}
                      </span>
                      <strong>{row.votes}</strong>
                      <small className="ya-admin__voters">Voted by {(voters[`${award.id}:${row.player_id}`] ?? []).join(", ") || "-"}</small>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};

/**
 * Admin only: the member results page as it would look if the season were published now, from the votes so far.
 * Nothing is published or saved; closed while you are not looking at it, refreshed while it is open.
 */
const ResultsPreview = ({ season }) => {
  const year = season.season_year;
  const [open, setOpen] = useState(false);
  const [awards, setAwards] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    const load = async () => {
      try {
        const rows = await fetchYearlyAwardResultsPreview(year);
        if (live) {
          setAwards(groupResults(rows));
          setError("");
        }
      } catch (e) {
        if (live) setError(e?.message || "Could not load the preview.");
      }
    };
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [open, year]);

  return (
    <section className="ballon-dor-admin__card">
      <h4>Results preview</h4>
      <p className="player-admin-help">
        See the winners page as members would see it if you published right now, whatever the status. Only admins see this; nothing is published or saved, and ties show as joint winners.
      </p>
      <div className="player-admin-toolbar">
        <button type="button" className="btn btn-secondary" onClick={() => setOpen((value) => !value)}>
          {open ? "Hide the preview" : "👀 Preview the results"}
        </button>
      </div>
      {error ? <p className="error-message">{error}</p> : null}
      {open && awards ? <YearlyResults title={season.title || `Yearly Awards ${year}`} awards={awards} preview /> : null}
    </section>
  );
};

/** Admin: who has voted and how the awards stand right now. Only admins can read these. */
export const YearlyAwardsMonitoring = ({ season, awards }) => {
  const year = season.season_year;
  const [state, setState] = useState({ turnout: [], tally: [], ballots: [] });
  const [message, setMessage] = useState({ kind: "", text: "" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [turnout, tally, ballots] = await Promise.all([fetchYearlyAwardTurnout(year), fetchYearlyAwardTally(year), fetchYearlyAwardBallots(year)]);
      setState({ turnout, tally, ballots });
    } catch (e) {
      setMessage({ kind: "error", text: e?.message || "Could not load the monitoring data." });
    }
  }, [year]);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const clearAll = async () => {
    if (!window.confirm(`Remove every vote cast for ${year}? This cannot be undone.`)) return;
    setBusy(true);
    setMessage({ kind: "", text: "" });
    try {
      const removed = await clearYearlyAwardVotes(year);
      await load();
      setMessage({ kind: "info", text: `${removed} vote${removed === 1 ? "" : "s"} removed.` });
    } catch (e) {
      setMessage({ kind: "error", text: e?.message || "Could not remove the votes." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ballon-dor-admin__sections">
      <Turnout turnout={state.turnout} />
      <Tally awards={awards} tally={state.tally} ballots={state.ballots} />
      <ResultsPreview season={season} />
      {season.status !== "published" ? (
        <section className="ballon-dor-admin__card">
          <h4>Start over</h4>
          <p className="player-admin-help">Removes every vote for this season, for example after rehearsing with the tab set to admins only.</p>
          <div className="player-admin-toolbar">
            <button type="button" className="btn btn-secondary" onClick={clearAll} disabled={busy || state.tally.length === 0}>
              🧹 Remove all votes
            </button>
          </div>
        </section>
      ) : null}
      {message.text ? <div className={message.kind === "error" ? "error-message" : "info-message"}>{message.text}</div> : null}
    </div>
  );
};
