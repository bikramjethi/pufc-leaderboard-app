import { useState } from "react";
import { Select } from "../ui/index.js";
import { refreshPlayerProfiles } from "../../services/refreshPlayerProfiles";

const YEARS = ["2024", "2025", "2026", "2027", "2028", "2029", "2030"];

/** Runs the local backfill server call that rewrites the bundled JSON files from Supabase. */
export const BackfillPanel = () => {
  const [year, setYear] = useState("2026");
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");

  const run = async () => {
    setRunning(true);
    setMessage("");
    try {
      const response = await fetch("http://localhost:3001/api/backfill-from-supabase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ season: Number(year) }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || "Backfill failed.");
      }
      const files = Array.isArray(data.filesUpdated) ? data.filesUpdated.join(", ") : "";
      setMessage(`Backfill completed for ${year}. Updated: ${files}`);
      await refreshPlayerProfiles();
    } catch (e) {
      setMessage(e?.message || "Backfill failed. Ensure local server is running with Supabase service credentials.");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="player-admin-panel">
      <h3>Backfill JSON from Supabase</h3>
      <p className="player-admin-help">
        One-click backfill. 2024/2025 updates weekly attendance JSON only. 2026+ updates weekly,
        attendance leaderboard, stats leaderboard, and player profiles JSON.
      </p>
      <div className="player-admin-add-row">
        <Select value={year} onChange={(e) => setYear(e.target.value)}>
          {YEARS.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </Select>
        <button className="btn btn-primary" onClick={run} disabled={running}>
          {running ? "Running..." : "Backfill"}
        </button>
      </div>
      {message ? <div className="info-message">{message}</div> : null}
      <p className="player-admin-help">
        Start local server with: <code>node --env-file=.env scripts/save-match-server.js</code>
      </p>
    </div>
  );
};
