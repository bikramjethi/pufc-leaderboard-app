import { useCallback, useEffect, useState } from "react";
import { Select } from "../../ui/index.js";
import { useYearlyAwardList } from "../../../hooks/useYearlyAwardList.js";
import { createYearlyAwardSeason, fetchYearlyAwardSeasons } from "../../../services/supabase/yearlyAwards.js";
import { YEARLY_STATUS_LABELS } from "../../../utils/yearly-awards.js";
import { YearlyAwardsMonitoring } from "./YearlyAwardsMonitoring.jsx";
import { YearlyAwardsSetup } from "./YearlyAwardsSetup.jsx";
import { YearlyAwardsStatus } from "./YearlyAwardsStatus.jsx";
import "../ballon-dor/BallonDorAdmin.css";
import "./YearlyAwardsAdmin.css";

const VIEWS = [
  { id: "setup", label: "Setup" },
  { id: "monitoring", label: "Monitoring" },
];

/** What a new season starts from: the default awards, or a copy of an earlier season's list. */
const DEFAULT_START = "default";

/**
 * Admin only. Admins Corner > Yearly Awards: pick (or start) a season, then work in its sub-tabs. Every
 * year has its own awards, so next year is a new season (copy last year's list, change what you like),
 * and earlier years stay exactly as they were announced.
 */
export const YearlyAwardsPanel = () => {
  const [seasons, setSeasons] = useState([]);
  const [year, setYear] = useState(null);
  const [view, setView] = useState(VIEWS[0].id);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newYear, setNewYear] = useState(String(new Date().getFullYear()));
  const [copyFrom, setCopyFrom] = useState(DEFAULT_START);
  const [error, setError] = useState("");

  const load = useCallback(async (selectYear) => {
    setLoading(true);
    setError("");
    try {
      const rows = await fetchYearlyAwardSeasons();
      setSeasons(rows);
      setYear((current) => {
        const wanted = selectYear ?? current;
        return rows.some((row) => row.season_year === wanted) ? wanted : (rows[0]?.season_year ?? null);
      });
    } catch (e) {
      setError(e?.message || "Could not load the Yearly Awards seasons.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const { awards, error: awardsError, reload: reloadAwards } = useYearlyAwardList(year);

  const startSeason = async (event) => {
    event.preventDefault();
    const season = Number(newYear);
    if (!Number.isInteger(season) || season < 2000 || season > 2100) return setError("Enter a season year, for example 2026.");
    if (seasons.some((row) => row.season_year === season)) return setError(`${season} already exists. Pick it from the list.`);
    setCreating(true);
    setError("");
    try {
      await createYearlyAwardSeason({ season, copyFrom: copyFrom === DEFAULT_START ? null : Number(copyFrom) });
      await load(season);
    } catch (e) {
      setError(e?.message || "Could not start the season.");
    } finally {
      setCreating(false);
    }
    return undefined;
  };

  const selected = seasons.find((row) => row.season_year === year) ?? null;
  const refresh = () => load(selected?.season_year);

  return (
    <div className="player-admin-panel ballon-dor-admin">
      <h3>🎖️ Yearly Awards</h3>
      <p className="player-admin-help">
        The club's fun awards, voted by members once a year. Start a season with the default awards or copy last year's list, add or
        remove awards, set a cut-off, then open voting and publish the winners. Earlier years stay as they were announced.
      </p>

      <div className="ballon-dor-admin__season-bar">
        <label className="ballon-dor-admin__field">
          <span>Season</span>
          <Select value={year ?? ""} onChange={(e) => setYear(Number(e.target.value))} aria-label="Season" disabled={seasons.length === 0}>
            {seasons.length === 0 ? <option value="">No season yet</option> : null}
            {seasons.map((row) => (
              <option key={row.season_year} value={row.season_year}>
                {row.season_year} · {YEARLY_STATUS_LABELS[row.status] ?? row.status}
              </option>
            ))}
          </Select>
        </label>
        <form className="ballon-dor-admin__new-season" onSubmit={startSeason}>
          <input type="number" inputMode="numeric" min="2000" max="2100" value={newYear} onChange={(e) => setNewYear(e.target.value)} aria-label="New season year" />
          <Select value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)} aria-label="Start the new season from" disabled={creating || loading}>
            <option value={DEFAULT_START}>Default awards</option>
            {seasons.map((row) => (
              <option key={row.season_year} value={row.season_year}>
                Copy {row.season_year}
              </option>
            ))}
          </Select>
          <button type="submit" className="btn btn-secondary" disabled={creating || loading}>
            {creating ? "Starting..." : "➕ Start season"}
          </button>
        </form>
      </div>

      {error || awardsError ? <div className="error-message">{error || awardsError}</div> : null}
      {loading && seasons.length === 0 ? <p className="player-admin-help">Loading...</p> : null}

      {selected ? <YearlyAwardsStatus season={selected} awardCount={awards.length} onChanged={refresh} /> : null}

      {selected ? (
        <div className="stats-view-tabs" role="tablist" aria-label="Yearly Awards views">
          {VIEWS.map((item) => (
            <button key={item.id} type="button" role="tab" aria-selected={view === item.id} className={`stats-view-tab ${view === item.id ? "active" : ""}`} onClick={() => setView(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
      ) : null}

      {selected && view === "setup" ? (
        <YearlyAwardsSetup key={selected.season_year} season={selected} awards={awards} onAwardsChanged={reloadAwards} onChanged={refresh} />
      ) : null}
      {selected && view === "monitoring" ? <YearlyAwardsMonitoring key={selected.season_year} season={selected} awards={awards} /> : null}
      {!selected && !loading && !error ? <p className="player-admin-help">No season yet. Enter a year above and press Start season.</p> : null}
    </div>
  );
};
