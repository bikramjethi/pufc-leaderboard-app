import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchMemberLogins, fetchMemberProfiles } from "../../services/supabase/data";
import { fetchMemberActivity } from "../../services/supabase/activity";
import {
  countSeenWithin,
  formatLastLogin,
  getLoginState,
  namesToChase,
  sortMemberLogins,
  summarizeMemberLogins,
  summarizeProfiles,
  withActivity,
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
  const [activityUnavailable, setActivityUnavailable] = useState(false);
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
      // Visit counts are a bonus too (they need the activity functions from rls.sql).
      const activity = await fetchMemberActivity().catch(() => null);
      setActivityUnavailable(activity === null);
      setRows(withActivity(withProfileProgress(logins, profiles), activity));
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
        Last login is the last time the member typed their password. Last seen and the visit counts come
        from visit tracking, which records only signed-in members (never guests) and works even when the
        browser keeps a session open. A visit is a session: it starts when a member opens the app, and a
        tab left open counts again after 30 minutes away. Counting starts once the activity SQL is run, so
        earlier visits are not included.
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
      {!loading && !error && !activityUnavailable ? (
        <p className="player-admin-help">
          Seen in the last 7 days: {countSeenWithin(rows, 7)} of {summary.total - summary["no-login"]} members with a
          login · last 30 days: {countSeenWithin(rows, 30)}
        </p>
      ) : null}
      {activityUnavailable && !loading && !error ? (
        <p className="player-admin-help">Visit counts are unavailable (run supabase/schema.sql and rls.sql to turn on visit tracking).</p>
      ) : null}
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
                {activityUnavailable ? null : (
                  <>
                    <th title="Sessions in the last 7 days">Visits 7d</th>
                    <th title="Sessions in the last 30 days">Visits 30d</th>
                    <th title="Different days with a visit in the last 30 days">Days active 30d</th>
                    <th>Last seen</th>
                  </>
                )}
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
                  {activityUnavailable ? null : (
                    <>
                      <td>{row.has_login ? row.visits7d : "—"}</td>
                      <td>{row.has_login ? row.visits30d : "—"}</td>
                      <td>{row.has_login ? row.activeDays30d : "—"}</td>
                      <td title={row.lastSeen ? new Date(row.lastSeen).toLocaleString() : ""}>
                        {row.has_login ? formatLastLogin(row.lastSeen) : "—"}
                      </td>
                    </>
                  )}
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
