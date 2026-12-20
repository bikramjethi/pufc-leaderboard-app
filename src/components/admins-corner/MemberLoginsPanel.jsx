import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchMemberLogins } from "../../services/supabase/data";
import {
  formatLastLogin,
  getLoginState,
  sortMemberLogins,
  summarizeMemberLogins,
} from "./member-logins-utils.js";

const STATE_LABELS = {
  "no-login": "No login yet",
  never: "Never logged in",
  "signed-in": "Has logged in",
};

/** Admin only: who has a login, who has used it, and who still needs one created. */
export const MemberLoginsPanel = () => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setRows(await fetchMemberLogins());
    } catch (e) {
      setError(e?.message || "Could not load member logins.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sorted = useMemo(() => sortMemberLogins(rows), [rows]);
  const summary = useMemo(() => summarizeMemberLogins(rows), [rows]);

  return (
    <div className="player-admin-panel">
      <h3>Member logins</h3>
      <p className="player-admin-help">
        Last login is the last time the member typed their password. A session the browser keeps
        open does not update it, so it shows when they last logged in, not when they last visited.
        Players marked "Needs login" with no login yet are created with{" "}
        <code>npm run create-members</code>.
      </p>
      <div className="player-admin-toolbar">
        <button className="btn btn-secondary" onClick={load} disabled={loading}>
          {loading ? "Loading..." : "Refresh"}
        </button>
        {!loading && !error ? (
          <span className="player-admin-help">
            {summary["signed-in"]} of {summary.total} have logged in · {summary.never} never logged in ·{" "}
            {summary["no-login"]} without a login yet
          </span>
        ) : null}
      </div>
      {error ? <div className="error-message">{error}</div> : null}
      {!error && !loading && rows.length === 0 ? (
        <p className="player-admin-help">No members yet. Mark players "Needs login" first.</p>
      ) : null}
      {rows.length > 0 ? (
        <div className="player-admin-table-wrap">
          <table className="player-admin-table">
            <thead>
              <tr>
                <th>Player</th>
                <th>Member ID</th>
                <th>Status</th>
                <th>Last login</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((row) => (
                <tr key={row.player_name}>
                  <td>{row.player_name}</td>
                  <td>{row.member_id ?? "—"}</td>
                  <td>
                    {STATE_LABELS[getLoginState(row)]}
                    {row.has_login && row.is_active === false ? " · inactive" : ""}
                  </td>
                  <td title={row.last_sign_in_at ? new Date(row.last_sign_in_at).toLocaleString() : ""}>
                    {formatLastLogin(row.last_sign_in_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
};
