import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchMemberLogins, fetchMemberProfiles } from "../../services/supabase/data";
import {
  formatLastLogin,
  getLoginState,
  namesToChase,
  sortMemberLogins,
  summarizeMemberLogins,
  summarizeProfiles,
  withProfileProgress,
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
  const [profilesUnavailable, setProfilesUnavailable] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setCopied(false);
    try {
      const logins = await fetchMemberLogins();
      // Profile progress is a bonus: if profiles cannot be read, still show the logins.
      const profiles = await fetchMemberProfiles().catch(() => null);
      setProfilesUnavailable(profiles === null);
      setRows(withProfileProgress(logins, profiles));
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
  const profileSummary = useMemo(() => summarizeProfiles(rows), [rows]);
  const toChase = useMemo(() => namesToChase(rows), [rows]);

  const copyToChase = async () => {
    try {
      await navigator.clipboard.writeText(toChase.join(", "));
      setCopied(true);
    } catch {
      setError("Could not copy. Select the names in the table instead.");
    }
  };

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
      {!loading && !error && !profilesUnavailable && profileSummary.members > 0 ? (
        <div className="player-admin-toolbar">
          <span className="player-admin-help">
            Profiles: {profileSummary.started} of {profileSummary.members} members with a login have answered at least
            one question · {profileSummary.complete} complete · {profileSummary.withPhoto} added a photo
          </span>
          <button className="btn btn-secondary" onClick={copyToChase} disabled={toChase.length === 0}>
            {copied ? "Copied" : `Copy names with an empty profile (${toChase.length})`}
          </button>
        </div>
      ) : null}
      {profilesUnavailable && !loading ? (
        <p className="player-admin-help">Profile progress is unavailable (could not load member profiles).</p>
      ) : null}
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
                <th>Profile</th>
                <th>Photo</th>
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
                  <td>{row.has_login && row.profileFilled !== null ? `${row.profileFilled}/${row.profileTotal}` : "—"}</td>
                  <td>{row.has_login && row.hasPhoto !== null ? (row.hasPhoto ? "✓" : "—") : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
};
