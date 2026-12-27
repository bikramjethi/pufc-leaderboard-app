import { useCallback, useEffect, useState } from "react";
import { Select } from "../../ui/index.js";
import { createBallonDorSeason, fetchBallonDorSeasons } from "../../../services/supabase/ballonDor.js";
import { STATUS_LABELS, ceremonyAvailable } from "../../../utils/ballon-dor.js";
import { BallonDorConfig } from "./BallonDorConfig.jsx";
import { BallonDorCeremony } from "./BallonDorCeremony.jsx";
import { BallonDorMonitoring } from "./BallonDorMonitoring.jsx";
import { BallonDorVotingControl } from "./BallonDorVotingControl.jsx";
import "./BallonDorAdmin.css";

/** The sub-tabs. Ceremony only exists once voting has closed, so the screens stay uncluttered until then. */
const VIEWS = [
  { id: "configuration", label: "Configuration", Component: BallonDorConfig },
  { id: "monitoring", label: "Monitoring", Component: BallonDorMonitoring },
  { id: "ceremony", label: "Ceremony", Component: BallonDorCeremony, available: (season) => ceremonyAvailable(season.status) },
];

/**
 * Admin only. Admins Corner > Ballon d'Or: pick (or start) a season, then work in its sub-tabs. The
 * seasons are loaded here once so every sub-tab sees the same selected season.
 */
export const BallonDorPanel = () => {
  const [seasons, setSeasons] = useState([]);
  const [year, setYear] = useState(null);
  const [view, setView] = useState(VIEWS[0].id);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newYear, setNewYear] = useState(String(new Date().getFullYear()));
  const [error, setError] = useState("");

  const load = useCallback(async (selectYear) => {
    setLoading(true);
    setError("");
    try {
      const rows = await fetchBallonDorSeasons();
      setSeasons(rows);
      setYear((current) => {
        const wanted = selectYear ?? current;
        return rows.some((row) => row.season_year === wanted) ? wanted : (rows[0]?.season_year ?? null);
      });
    } catch (e) {
      setError(e?.message || "Could not load the Ballon d'Or seasons.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const startSeason = async (event) => {
    event.preventDefault();
    const season = Number(newYear);
    if (!Number.isInteger(season) || season < 2000 || season > 2100) return setError("Enter a season year, for example 2026.");
    if (seasons.some((row) => row.season_year === season)) return setError(`${season} already exists. Pick it from the list.`);
    setCreating(true);
    setError("");
    try {
      await createBallonDorSeason({ season });
      await load(season);
    } catch (e) {
      setError(e?.message || "Could not start the season.");
    } finally {
      setCreating(false);
    }
    return undefined;
  };

  const selected = seasons.find((row) => row.season_year === year) ?? null;
  const views = selected ? VIEWS.filter((item) => !item.available || item.available(selected)) : VIEWS.slice(0, 1);
  // A view that is not available for this season (for example Ceremony on a draft) falls back to the first one.
  const active = views.find((item) => item.id === view) ?? views[0];
  const { Component } = active;

  return (
    <div className="player-admin-panel ballon-dor-admin">
      <h3>🏆 Ballon d'Or</h3>
      <p className="player-admin-help">
        The yearly vote for the club's best player. Pick a season, or start a new one: it copies the settings of the
        latest earlier season, so next year is just a new year and a few clicks.
      </p>

      <div className="ballon-dor-admin__season-bar">
        <label className="ballon-dor-admin__field">
          <span>Season</span>
          <Select value={year ?? ""} onChange={(e) => setYear(Number(e.target.value))} aria-label="Season" disabled={seasons.length === 0}>
            {seasons.length === 0 ? <option value="">No season yet</option> : null}
            {seasons.map((row) => (
              <option key={row.season_year} value={row.season_year}>
                {row.season_year} · {STATUS_LABELS[row.status] ?? row.status}
              </option>
            ))}
          </Select>
        </label>
        <form className="ballon-dor-admin__new-season" onSubmit={startSeason}>
          <input
            type="number"
            inputMode="numeric"
            min="2000"
            max="2100"
            value={newYear}
            onChange={(e) => setNewYear(e.target.value)}
            aria-label="New season year"
          />
          <button type="submit" className="btn btn-secondary" disabled={creating || loading}>
            {creating ? "Starting..." : "➕ Start season"}
          </button>
        </form>
      </div>

      {error ? <div className="error-message">{error}</div> : null}
      {loading && seasons.length === 0 ? <p className="player-admin-help">Loading...</p> : null}

      {selected ? <BallonDorVotingControl season={selected} onChanged={() => load(selected.season_year)} /> : null}

      {views.length > 1 ? (
        <div className="stats-view-tabs" role="tablist" aria-label="Ballon d'Or views">
          {views.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active.id === item.id}
              className={`stats-view-tab ${active.id === item.id ? "active" : ""}`}
              onClick={() => setView(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}

      {selected ? (
        <Component key={selected.season_year} season={selected} onChanged={() => load(selected.season_year)} />
      ) : !loading && !error ? (
        <p className="player-admin-help">No season yet. Enter a year above and press Start season.</p>
      ) : null}
    </div>
  );
};
