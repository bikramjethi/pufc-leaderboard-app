import { useCallback, useEffect, useState } from "react";
import { Select } from "../../ui/index.js";
import { fetchSeasonOverview, setDefaultSeason, setSeasonStatus, startSeason } from "../../../services/supabase/seasonControl.js";
import { WEEKDAY_OPTIONS, nextSeasonYear, startSeasonProblem } from "../../../utils/season-control.js";
import "../ballon-dor/BallonDorAdmin.css";
import "./SeasonControl.css";

const NO_DAY = "";
const SAVED_NOTE = "Saved. Visitors pick the change up the next time they open or reload the app.";

const dayOptions = (allowNone) => (
  <>
    {allowNone ? <option value={NO_DAY}>None</option> : null}
    {WEEKDAY_OPTIONS.map((day) => (
      <option key={day.value} value={day.value}>
        {day.label}
      </option>
    ))}
  </>
);

const describeStart = (result) =>
  `Season ${result.season} started: ${result.matchesCreated} match${result.matchesCreated === 1 ? "" : "es"} scheduled. The default season is now ${result.default}.`;

/**
 * Admin only. Admins Corner > Season Control: start a new season (its match schedule is created for you) and pause or
 * resume seasons, with no code change. An active season takes match entries and can be the default season that every
 * tab opens on. A paused season stays visible everywhere as history but is left out of Match Entry and cannot be the default.
 */
export const SeasonControlPanel = () => {
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [newYear, setNewYear] = useState(String(new Date().getFullYear()));
  const [weekend, setWeekend] = useState("6");
  const [midweek, setMidweek] = useState("2");
  const [makeDefault, setMakeDefault] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await fetchSeasonOverview();
      setRows(data);
      setNewYear(String(nextSeasonYear(data.map((row) => row.season_year))));
    } catch (e) {
      setError(e?.message || "Could not load the seasons.");
      setRows((current) => current ?? []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (action, done) => {
    setBusy(true);
    setError("");
    setInfo("");
    try {
      const result = await action();
      await load();
      setInfo(done(result));
    } catch (e) {
      setError(e?.message || "That did not work.");
    } finally {
      setBusy(false);
    }
  };

  const start = (event) => {
    event.preventDefault();
    const problem = startSeasonProblem({ year: newYear, weekend, midweek });
    if (problem) return setError(problem);
    const year = Number(newYear);
    const exists = (rows ?? []).some((row) => row.season_year === year);
    const days = [weekend, midweek].filter((day) => day !== NO_DAY).map((day) => WEEKDAY_OPTIONS.find((o) => o.value === day)?.label + "s").join(" and ");
    const text = `${exists ? `Season ${year} already exists. Re-starting it adds any missing match days (${days}), keeps every match already entered, and makes it active` : `Start season ${year}? This schedules every ${days} of ${year} as a match to be played`}${makeDefault ? " and makes it the default season for everyone" : ""}. Continue?`;
    if (!window.confirm(text)) return undefined;
    return run(
      () => startSeason({ season: year, makeDefault, weekend: weekend === NO_DAY ? null : Number(weekend), midweek: midweek === NO_DAY ? null : Number(midweek) }),
      (result) => `${describeStart(result)} ${SAVED_NOTE}`
    );
  };

  const changeStatus = (row, status) => {
    const verb = status === "paused" ? "Pause" : "Resume";
    const text =
      status === "paused"
        ? `Pause season ${row.season_year}? It stays visible everywhere as history, but Match Entry no longer offers it and it cannot be the default season. Nothing is deleted.`
        : `Resume season ${row.season_year}? It will take match entries again.`;
    if (!window.confirm(text)) return undefined;
    return run(() => setSeasonStatus(row.season_year, status), () => `Season ${row.season_year} ${verb === "Pause" ? "paused" : "resumed"}. ${SAVED_NOTE}`);
  };

  const makeDefaultSeason = (row) => {
    if (!window.confirm(`Make ${row.season_year} the default season? Every tab will open on ${row.season_year}.`)) return undefined;
    return run(() => setDefaultSeason(row.season_year), () => `${row.season_year} is now the default season. ${SAVED_NOTE}`);
  };

  return (
    <div className="player-admin-panel ballon-dor-admin">
      <h3>🗓️ Season Control</h3>
      <p className="player-admin-help">
        Start a new season and pause or resume seasons without touching the code. An <strong>active</strong> season takes match entries and
        can be the <strong>default</strong> season that every tab opens on. A <strong>paused</strong> season stays visible everywhere as
        history but is left out of Match Entry and cannot be the default. Pausing never deletes anything.
      </p>

      <section className="ballon-dor-admin__card">
        <h4>Seasons</h4>
        {rows === null ? <p className="ballon-dor-admin__muted">Loading...</p> : null}
        {rows?.length === 0 ? <p className="ballon-dor-admin__muted">No season found yet. Start one below.</p> : null}
        {rows?.length > 0 ? (
          <div className="player-admin-table-wrap">
            <table className="player-admin-table">
              <thead>
                <tr>
                  <th>Season</th>
                  <th>Status</th>
                  <th>Matches</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.season_year}>
                    <td>
                      <strong>{row.season_year}</strong>
                      {row.is_default ? <span className="sc-chip sc-chip--default">Default</span> : null}
                    </td>
                    <td>
                      <span className={`sc-chip sc-chip--${row.status}`}>{row.status === "paused" ? "Paused" : "Active"}</span>
                    </td>
                    <td>
                      {row.played} played
                      {row.cancelled > 0 ? `, ${row.cancelled} cancelled` : ""} of {row.matches} scheduled
                    </td>
                    <td className="sc-actions">
                      {row.status === "paused" ? (
                        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => changeStatus(row, "active")}>
                          ▶ Resume
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          disabled={busy || row.is_default}
                          title={row.is_default ? "Make another season the default before pausing this one." : undefined}
                          onClick={() => changeStatus(row, "paused")}
                        >
                          ⏸ Pause
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={busy || row.is_default || row.status === "paused"}
                        title={row.status === "paused" ? "Resume the season first." : undefined}
                        onClick={() => makeDefaultSeason(row)}
                      >
                        ⭐ Make default
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <section className="ballon-dor-admin__card">
        <h4>Start a new season</h4>
        <p className="player-admin-help">
          Creates the year's match schedule (one match on each match day you choose, for example every Saturday and every Tuesday), marks the
          season active and, if ticked, makes it the default. Matches that already exist are never changed, so starting a season twice is safe.
        </p>
        <form className="sc-start" onSubmit={start}>
          <label className="ballon-dor-admin__field">
            <span>Season</span>
            <input type="number" inputMode="numeric" min="2026" max="2100" value={newYear} onChange={(e) => setNewYear(e.target.value)} aria-label="Season year" disabled={busy} />
          </label>
          <label className="ballon-dor-admin__field">
            <span>Weekend match day</span>
            <Select value={weekend} onChange={(e) => setWeekend(e.target.value)} aria-label="Weekend match day" disabled={busy}>
              {dayOptions(true)}
            </Select>
          </label>
          <label className="ballon-dor-admin__field">
            <span>Midweek match day</span>
            <Select value={midweek} onChange={(e) => setMidweek(e.target.value)} aria-label="Midweek match day" disabled={busy}>
              {dayOptions(true)}
            </Select>
          </label>
          <label className="sc-start__default">
            <input type="checkbox" checked={makeDefault} onChange={(e) => setMakeDefault(e.target.checked)} disabled={busy} />
            Make it the default season
          </label>
          <button type="submit" className="btn btn-primary" disabled={busy || rows === null}>
            {busy ? "Working..." : "➕ Start season"}
          </button>
        </form>
      </section>

      {error ? <div className="error-message">{error}</div> : null}
      {info ? <div className="info-message">{info}</div> : null}
    </div>
  );
};
