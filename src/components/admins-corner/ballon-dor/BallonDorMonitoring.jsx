import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Select } from "../../ui/index.js";
import { fetchBallonDorStandings, fetchBallonDorVoters, setBallonDorTiebreak } from "../../../services/supabase/ballonDor.js";
import { filterVoters, settingsLocked, turnoutSummary, votesByNominee } from "../../../utils/ballon-dor.js";

/** How often the numbers refresh by themselves while this tab is open. */
const REFRESH_MS = 30_000;

const TiebreakCell = ({ row, disabled, onSave }) => {
  const [value, setValue] = useState(row.tiebreak_order == null ? "" : String(row.tiebreak_order));
  if (!row.is_tied && row.tiebreak_order == null) return null;
  const parsed = value.trim() === "" ? null : Number(value);
  const valid = parsed === null || (Number.isInteger(parsed) && parsed >= 0);
  const unchanged = parsed === (row.tiebreak_order ?? null);
  return (
    <span className="ballon-dor-admin__tiebreak">
      <input type="number" min="0" value={value} onChange={(e) => setValue(e.target.value)} aria-label={`Tie-break order for ${row.player_name}`} placeholder="order" />
      <button type="button" className="btn btn-secondary" disabled={disabled || !valid || unchanged} onClick={() => onSave(row.player_id, parsed)}>
        Set
      </button>
    </span>
  );
};

const Standings = ({ standings, busy, locked, onTiebreak }) => {
  const published = standings.filter((row) => row.published).length;
  return (
    <section className="ballon-dor-admin__card">
      <h4>Live standings (places 1 to {published || "…"} are published)</h4>
      <p className="player-admin-help">
        Computed from the votes cast so far with the points saved in Configuration. Only admins see this page. Ties on points
        are split by more 1st-choice votes, then more 2nd-choice votes, then more 3rd-choice votes, then more matches played that season; if players are still level, set a tie-break order
        (the lower number places higher). Tie-breaks are locked once the reveal has started.
      </p>
      {standings.length === 0 ? (
        <p className="player-admin-help">No nominees yet.</p>
      ) : (
        <div className="player-admin-table-wrap">
          <table className="player-admin-table">
            <thead>
              <tr>
                <th>Place</th>
                <th>Player</th>
                <th>Points</th>
                <th>1st</th>
                <th>2nd</th>
                <th>3rd</th>
                <th>Votes</th>
                <th>Tie</th>
              </tr>
            </thead>
            <tbody>
              {standings.map((row, index) => (
                <Fragment key={row.player_id}>
                  {index === published && published > 0 ? (
                    <tr key="cut" className="ballon-dor-admin__cut">
                      <td colSpan={8}>Not published below this line</td>
                    </tr>
                  ) : null}
                  <tr className={row.published ? "" : "ballon-dor-admin__muted"}>
                    <td>{row.place}</td>
                    <td>{row.player_name}</td>
                    <td><strong>{row.points}</strong></td>
                    <td>{row.first_votes}</td>
                    <td>{row.second_votes}</td>
                    <td>{row.third_votes}</td>
                    <td>{row.total_votes}</td>
                    <td>
                      {row.is_tied ? <span className="ballon-dor-admin__tied">tied </span> : null}
                      <TiebreakCell key={`${row.player_id}-${row.tiebreak_order}`} row={row} disabled={busy || locked} onSave={onTiebreak} />
                    </td>
                  </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

const Turnout = ({ summary }) => (
  <section className="ballon-dor-admin__card">
    <h4>Turnout</h4>
    <p>
      <strong>{summary.voted}</strong> of <strong>{summary.eligible}</strong> members have voted ({summary.pct}%).{" "}
      {summary.pending > 0 ? `${summary.pending} still to vote.` : summary.eligible > 0 ? "Everyone has voted." : ""}
    </p>
    <div className="ballon-dor-admin__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={summary.pct} aria-label="Turnout">
      <span style={{ width: `${summary.pct}%` }} />
    </div>
    {summary.inactive > 0 ? (
      <p className="player-admin-help">{summary.inactive} member login{summary.inactive === 1 ? " is" : "s are"} switched off and not counted.</p>
    ) : null}
  </section>
);

const ByMember = ({ voters }) => {
  const [query, setQuery] = useState("");
  const [show, setShow] = useState("all");
  const rows = useMemo(() => filterVoters(voters, { query, show }), [voters, query, show]);
  return (
    <>
      <div className="player-admin-toolbar">
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a member" aria-label="Find a member" />
        <Select value={show} onChange={(e) => setShow(e.target.value)} aria-label="Show members">
          <option value="all">All members</option>
          <option value="voted">Voted</option>
          <option value="pending">Not voted yet</option>
        </Select>
        <span className="player-admin-help">{rows.length} shown</span>
      </div>
      <div className="player-admin-table-wrap">
        <table className="player-admin-table">
          <thead>
            <tr>
              <th>Member</th>
              <th>1st choice</th>
              <th>2nd choice</th>
              <th>3rd choice</th>
              <th>Voted at</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((voter) => (
              <tr key={voter.voter_player_id}>
                <td>{voter.voter_name}{voter.is_active ? "" : <em> (login off)</em>}</td>
                {voter.voted_at ? (
                  <>
                    <td>{voter.first_name}</td>
                    <td>{voter.second_name}</td>
                    <td>{voter.third_name}</td>
                    <td>{new Date(voter.voted_at).toLocaleString()}</td>
                  </>
                ) : (
                  <td colSpan={4}><em>Has not voted yet</em></td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
};

const ByNominee = ({ voters }) => {
  const rows = useMemo(() => votesByNominee(voters), [voters]);
  if (rows.length === 0) return <p className="player-admin-help">No votes yet.</p>;
  return (
    <div className="player-admin-table-wrap">
      <table className="player-admin-table">
        <thead>
          <tr>
            <th>Nominee</th>
            <th>Named 1st by</th>
            <th>Named 2nd by</th>
            <th>Named 3rd by</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>{row.name}</td>
              <td>{row.first.join(", ") || "—"}</td>
              <td>{row.second.join(", ") || "—"}</td>
              <td>{row.third.join(", ") || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

/**
 * Admin > Ballon d'Or > Monitoring, for one season: turnout, who has not voted, who voted for whom (by
 * member or by nominee) and the live standings. Admin only: the database functions behind it refuse
 * anyone else. Refreshes every 30 seconds while open.
 */
export const BallonDorMonitoring = ({ season }) => {
  const year = season.season_year;
  const [voters, setVoters] = useState([]);
  const [standings, setStandings] = useState([]);
  const [view, setView] = useState("member");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [voterRows, standingRows] = await Promise.all([fetchBallonDorVoters(year), fetchBallonDorStandings(year)]);
      setVoters(voterRows);
      setStandings(standingRows);
      setUpdatedAt(new Date());
      setError("");
    } catch (e) {
      setError(e?.message || "Could not load the monitoring data.");
    } finally {
      setLoading(false);
    }
  }, [year]);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const tiebreak = async (playerId, order) => {
    setBusy(true);
    try {
      await setBallonDorTiebreak(year, playerId, order);
      await load();
    } catch (e) {
      setError(e?.message || "Could not save the tie-break.");
    } finally {
      setBusy(false);
    }
  };

  const summary = useMemo(() => turnoutSummary(voters), [voters]);

  return (
    <div className="ballon-dor-admin__sections">
      <div className="player-admin-toolbar">
        <button type="button" className="btn btn-secondary" onClick={load} disabled={loading}>
          {loading ? "Refreshing..." : "🔄 Refresh"}
        </button>
        {updatedAt ? <span className="player-admin-help">Updated {updatedAt.toLocaleTimeString()}. Refreshes by itself every 30 seconds.</span> : null}
      </div>
      {error ? <div className="error-message">{error}</div> : null}
      {season.status === "draft" ? <p className="player-admin-help">Voting has not opened yet, so there are no votes.</p> : null}

      <Turnout summary={summary} />

      <section className="ballon-dor-admin__card">
        <h4>Who voted for whom</h4>
        <div className="stats-view-tabs" role="tablist" aria-label="Votes view">
          {[
            ["member", "By member"],
            ["nominee", "By nominee"],
          ].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={view === id} className={`stats-view-tab ${view === id ? "active" : ""}`} onClick={() => setView(id)}>
              {label}
            </button>
          ))}
        </div>
        {view === "member" ? <ByMember voters={voters} /> : <ByNominee voters={voters} />}
      </section>

      <Standings standings={standings} busy={busy} locked={settingsLocked(season.status)} onTiebreak={tiebreak} />
    </div>
  );
};
