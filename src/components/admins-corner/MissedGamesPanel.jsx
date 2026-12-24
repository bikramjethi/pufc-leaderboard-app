import { useEffect, useMemo, useState } from "react";
import { Select } from "../ui/index.js";
import { listSeasonYears, loadSeasonMatches } from "../../services/season-matches.js";
import { missedGames, seasonPlayerNames } from "../../utils/missed-games.js";

/**
 * Admin tool: pick a season and a player to see which games of that season the player missed.
 * Only games that were played count (cancelled and upcoming ones are ignored). Optionally leave out
 * the games before the player's first appearance, so a mid-season joiner is not "missing" the
 * weeks before they arrived.
 */
export const MissedGamesPanel = () => {
  const [seasons, setSeasons] = useState([]);
  const [season, setSeason] = useState("");
  const [matches, setMatches] = useState([]);
  const [player, setPlayer] = useState("");
  const [sinceFirst, setSinceFirst] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    listSeasonYears().then((years) => {
      if (cancelled) return;
      setSeasons(years);
      setSeason((current) => current || years[0] || "");
      if (years.length === 0) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!season) return undefined;
    let cancelled = false;
    setLoading(true);
    setError("");
    loadSeasonMatches(season)
      .then((rows) => {
        if (cancelled) return;
        setMatches(rows);
        setPlayer("");
      })
      .catch((e) => {
        if (cancelled) return;
        setMatches([]);
        setError(e?.message || "Could not load that season's matches.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [season]);

  const players = useMemo(() => seasonPlayerNames(matches), [matches]);
  const result = useMemo(
    () => (player ? missedGames(matches, player, { sinceFirstAppearance: sinceFirst }) : null),
    [matches, player, sinceFirst]
  );

  return (
    <div className="player-admin-panel">
      <h3>🚫 Missed games</h3>
      <p className="player-admin-help">
        Pick a season and a player to see the games they missed. Only games that were played count:
        cancelled and upcoming ones are left out.
      </p>

      <div className="player-admin-toolbar">
        <Select value={season} disabled={loading && seasons.length === 0} onChange={(e) => setSeason(e.target.value)} aria-label="Season">
          {seasons.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </Select>
        <Select value={player} disabled={loading || players.length === 0} onChange={(e) => setPlayer(e.target.value)} aria-label="Player">
          <option value="">{loading ? "Loading..." : "Choose a player..."}</option>
          {players.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Select>
        <label className="player-admin-tracked">
          <input type="checkbox" checked={sinceFirst} onChange={(e) => setSinceFirst(e.target.checked)} />
          Only count games from their first appearance
        </label>
      </div>

      {error ? <div className="error-message">{error}</div> : null}
      {!loading && !error && season && players.length === 0 ? (
        <p className="player-admin-help">No played games with a match sheet in {season} yet.</p>
      ) : null}

      {result ? (
        <>
          <p>
            <strong>{player}</strong> attended {result.attended} of {result.played} games in {season}
            {result.missed.length === 0 ? ": no missed games 🎉" : ` and missed ${result.missed.length}.`}
          </p>
          {result.missed.length > 0 ? (
            <div className="player-admin-table-wrap">
              <table className="player-admin-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Date</th>
                    <th>Day</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {result.missed.map((match, index) => (
                    <tr key={match.id}>
                      <td>{index + 1}</td>
                      <td>{match.date}</td>
                      <td>{match.day}</td>
                      <td>{match.isTournament ? "Tournament" : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
};
