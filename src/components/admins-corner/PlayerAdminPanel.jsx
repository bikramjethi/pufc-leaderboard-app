import { Select } from "../ui/index.js";
import { useEffect, useMemo, useState } from "react";
import {
  deletePlayerProfile,
  fetchAllKnownMatchPlayerNames,
  fetchPlayerProfiles,
  fetchStatsLeaderboardSeason,
  upsertPlayerProfile,
  upsertPlayerProfiles,
} from "../../services/supabase/data";
import { config } from "../../leaderboard-config.js";
import { refreshPlayerProfiles } from "../../services/refreshPlayerProfiles";
import { usePlayerProfiles } from "../../hooks/usePlayerProfiles";
import { getLocalMatchPlayerNames, isRealPlayerName } from "../../utils/all-known-players.js";
import {
  AVAILABILITY_OPTIONS,
  EMPTY_NEW_PLAYER,
  SEASON_FILTER,
  buildSeasonMatchesLookup,
  findRowProblem,
  findUnsyncedPlayerNames,
  getSeasonMatches,
  isRowDirty,
  passesSeasonFilter,
  staleNamesAfterRename,
  toAdminRow,
  toProfile,
} from "./player-admin-utils";

const NEEDS_LOGIN_HINT =
  "Tick the players who should get a member login. Nothing is created from here; it only marks who needs one. Saved with Update all.";

/** The season whose match counts help an admin decide who is active: the default stats season. */
const getReviewSeason = () => {
  const stats = config.STATS_LEADERBOARD || {};
  const isYear = (season) => /^\d{4}$/.test(String(season));
  if (isYear(stats.defaultSeason)) return String(stats.defaultSeason);
  const years = (stats.seasons || []).filter(isYear);
  return years.length > 0 ? String(years[years.length - 1]) : null;
};

export const PlayerAdminPanel = () => {
  const profiles = usePlayerProfiles();
  const reviewSeason = useMemo(getReviewSeason, []);
  // Lowercase name -> matches in the review season. Null until loaded, or if the fetch fails.
  const [seasonMatches, setSeasonMatches] = useState(null);
  const [seasonFilter, setSeasonFilter] = useState(SEASON_FILTER.all);
  const [playersLoading, setPlayersLoading] = useState(false);
  const [playersError, setPlayersError] = useState("");
  const [playersMessage, setPlayersMessage] = useState("");
  const [bulkSaving, setBulkSaving] = useState(false);
  const [syncingPlayers, setSyncingPlayers] = useState(false);
  const [newPlayer, setNewPlayer] = useState(EMPTY_NEW_PLAYER);
  // Unsaved edits: { [storedName]: { ...onlyTheFieldsTouched } }. Keeping just the
  // touched fields means an edit that matches the server again simply stops counting.
  const [edits, setEdits] = useState({});

  const items = useMemo(
    () =>
      (profiles || []).map(toAdminRow).map((server) => {
        const row = { ...server, ...edits[server.name] };
        return {
          originalName: server.name,
          row,
          dirty: isRowDirty(server, row),
          // Renaming here replaces the row (new id), which would orphan or duplicate a login.
          nameLocked: server.needsLogin,
        };
      }),
    [profiles, edits]
  );

  const dirtyItems = items.filter((item) => item.dirty);

  const editRow = (originalName, patch) => {
    setPlayersMessage("");
    setEdits((prev) => ({ ...prev, [originalName]: { ...prev[originalName], ...patch } }));
  };

  const untrackedCount = items.filter((item) => !item.row.isTracked).length;

  // Marks every untracked row as tracked. Nothing is saved until the admin saves.
  const trackAll = () => {
    setPlayersMessage("");
    setEdits((prev) => {
      const next = { ...prev };
      items.forEach(({ originalName, row }) => {
        if (!row.isTracked) next[originalName] = { ...next[originalName], isTracked: true };
      });
      return next;
    });
  };

  const discardEdits = (originalNames) =>
    setEdits((prev) => {
      const next = { ...prev };
      originalNames.forEach((name) => delete next[name]);
      return next;
    });

  const refreshPlayers = async () => {
    setPlayersLoading(true);
    setPlayersError("");
    try {
      await refreshPlayerProfiles();
    } catch (e) {
      setPlayersError(e?.message || "Failed to load players.");
    } finally {
      setPlayersLoading(false);
    }
  };

  // The panel only mounts while its tab is open, so mounting is the refresh trigger.
  useEffect(() => {
    refreshPlayers();
  }, []);

  // Best effort: the match counts only help with reviewing, so a failure just hides them.
  useEffect(() => {
    if (!reviewSeason) return undefined;
    let cancelled = false;
    fetchStatsLeaderboardSeason(reviewSeason)
      .then((rows) => {
        if (!cancelled) setSeasonMatches(buildSeasonMatchesLookup(rows));
      })
      .catch(() => {
        if (!cancelled) setSeasonMatches(null);
      });
    return () => {
      cancelled = true;
    };
  }, [reviewSeason]);

  const visibleItems = useMemo(
    () =>
      items.filter((item) =>
        passesSeasonFilter(getSeasonMatches(seasonMatches, item.originalName), seasonFilter)
      ),
    [items, seasonMatches, seasonFilter]
  );
  const needsLoginCount = items.filter((item) => item.row.needsLogin).length;

  const saveExistingPlayer = async (row, originalName) => {
    setPlayersError("");
    try {
      const nextName = String(row.name || "").trim();
      const prevName = String(originalName || "").trim();
      if (!nextName) {
        throw new Error("Player name is required.");
      }
      await upsertPlayerProfile(toProfile(row));
      if (prevName && prevName.toLowerCase() !== nextName.toLowerCase()) {
        await deletePlayerProfile(prevName);
      }
      discardEdits([prevName]);
      await refreshPlayers();
    } catch (e) {
      setPlayersError(e?.message || "Failed to save player.");
    }
  };

  // Saves every edited row in one request. Validation runs first because names are the
  // database key; deletes of renamed rows only happen after the upsert succeeded.
  const updateAll = async () => {
    setPlayersMessage("");
    const problem = findRowProblem(items.map((item) => item.row));
    if (problem) {
      setPlayersError(problem);
      return;
    }
    setPlayersError("");
    setBulkSaving(true);

    let saved = false;
    let error = "";
    let message = "";
    try {
      await upsertPlayerProfiles(dirtyItems.map((item) => toProfile(item.row)));
      saved = true;
      await Promise.all(staleNamesAfterRename(items).map(deletePlayerProfile));
      const count = dirtyItems.length;
      message = `Updated ${count} player${count === 1 ? "" : "s"}.`;
    } catch (e) {
      const reason = e?.message || "Failed to update players.";
      error = saved ? `Players were saved, but removing old names failed: ${reason}` : reason;
    }

    if (saved) {
      discardEdits(dirtyItems.map((item) => item.originalName));
      await refreshPlayers();
    }
    if (error) setPlayersError(error);
    setPlayersMessage(message);
    setBulkSaving(false);
  };

  const syncAllPlayers = async () => {
    setPlayersError("");
    setPlayersMessage("");
    setSyncingPlayers(true);

    try {
      // Include the latest profiles so the sync doesn't rely on a possibly stale hook snapshot.
      const latestProfiles = await fetchPlayerProfiles();
      const remoteNames = await fetchAllKnownMatchPlayerNames();
      const candidateNames = [
        ...getLocalMatchPlayerNames(),
        ...remoteNames.filter(isRealPlayerName),
      ];
      const missingNames = findUnsyncedPlayerNames(
        candidateNames,
        latestProfiles.map((profile) => profile.name)
      );

      if (missingNames.length === 0) {
        setPlayersMessage("All players found in match history already have profiles.");
        return;
      }

      const preview = missingNames.slice(0, 15).join(", ");
      const remaining = missingNames.length - 15;
      const details = remaining > 0 ? `${preview}, and ${remaining} more` : preview;
      const confirmed = window.confirm(
        `Add ${missingNames.length} player profile${missingNames.length === 1 ? "" : "s"} found in match history?\n\n${details}\n\nNew profiles will use the defaults shown in the Add Player form.`
      );
      if (!confirmed) return;

      await upsertPlayerProfiles(missingNames.map((name) => ({
        ...EMPTY_NEW_PLAYER,
        name,
      })).map(toProfile));
      await refreshPlayers();
      setPlayersMessage(`Synced ${missingNames.length} player profile${missingNames.length === 1 ? "" : "s"} from match history.`);
    } catch (e) {
      setPlayersError(e?.message || "Failed to sync players from match history.");
    } finally {
      setSyncingPlayers(false);
    }
  };

  const deleteExistingPlayer = async (name) => {
    if (!window.confirm(`Delete ${name}?`)) return;
    setPlayersError("");
    try {
      await deletePlayerProfile(name);
      await refreshPlayers();
    } catch (e) {
      setPlayersError(e?.message || "Failed to delete player.");
    }
  };

  const addPlayer = async () => {
    if (!newPlayer.name.trim()) {
      setPlayersError("Player name is required.");
      return;
    }
    setPlayersError("");
    try {
      await upsertPlayerProfile(toProfile(newPlayer));
      setNewPlayer(EMPTY_NEW_PLAYER);
      await refreshPlayers();
    } catch (e) {
      setPlayersError(e?.message || "Failed to add player.");
    }
  };

  return (
    <div className="player-admin-panel">
      <h3>Player Profiles</h3>
      <p className="player-admin-help">
        Manage names, positions, availability, tracked flag, Fresh Legs exclusion, and who needs a member login.
        Changes are saved to Supabase.
      </p>
      {playersError ? <div className="error-message">{playersError}</div> : null}
      {playersMessage ? <div className="info-message">{playersMessage}</div> : null}

      <div className="player-admin-toolbar">
        <button
          className="btn btn-secondary"
          onClick={syncAllPlayers}
          disabled={syncingPlayers || playersLoading || bulkSaving}
          title="Find player names in match history that don't have profiles yet, then add them with default settings."
        >
          {syncingPlayers ? "Syncing..." : "Sync all"}
        </button>
        <button
          className="btn btn-secondary"
          onClick={trackAll}
          disabled={untrackedCount === 0}
          title="Marks every untracked player below as Tracked. Nothing saves until you click Update all."
        >
          Track all{untrackedCount > 0 ? ` (${untrackedCount})` : ""}
        </button>
        <button
          className="btn btn-primary"
          onClick={updateAll}
          disabled={dirtyItems.length === 0 || bulkSaving}
          title="Saves every row with unsaved changes (highlighted below) in one request."
        >
          {bulkSaving
            ? "Updating..."
            : `Update all${dirtyItems.length > 0 ? ` (${dirtyItems.length})` : ""}`}
        </button>
        {seasonMatches ? (
          <label className="player-admin-tracked">
            Show
            <Select
              value={seasonFilter}
              aria-label="Filter players by matches played this season"
              onChange={(e) => setSeasonFilter(e.target.value)}
            >
              <option value={SEASON_FILTER.all}>All players</option>
              <option value={SEASON_FILTER.played}>Played in {reviewSeason}</option>
              <option value={SEASON_FILTER.none}>No matches in {reviewSeason}</option>
            </Select>
          </label>
        ) : null}
        <span className="player-admin-help">
          Sync all adds missing profiles from match history. Track all marks everyone as tracked.
          Update all saves highlighted edits. Needs login ticked: {needsLoginCount}.
        </span>
      </div>

      <div className="player-admin-add-row">
        <input
          type="text"
          placeholder="Player name"
          value={newPlayer.name}
          onChange={(e) => setNewPlayer((prev) => ({ ...prev, name: e.target.value }))}
        />
        <Select
          value={newPlayer.groupAvailibility}
          onChange={(e) =>
            setNewPlayer((prev) => ({ ...prev, groupAvailibility: e.target.value }))
          }
        >
          {AVAILABILITY_OPTIONS.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </Select>
        <input
          type="text"
          placeholder="Positions (comma-separated)"
          value={newPlayer.positionsText}
          onChange={(e) =>
            setNewPlayer((prev) => ({ ...prev, positionsText: e.target.value }))
          }
        />
        <label
          className="player-admin-tracked"
          title="Untracked players are left out of stats views (leaderboard, Insights, scorers chart, etc)."
        >
          <input
            type="checkbox"
            checked={newPlayer.isTracked}
            onChange={(e) => setNewPlayer((prev) => ({ ...prev, isTracked: e.target.checked }))}
          />
          Tracked
        </label>
        <label
          className="player-admin-tracked"
          title="Keeps this player off the Insights 'Fresh Legs' debutant list. Use it when a rename or name split mid-history could otherwise look like a brand-new debut (e.g. 'Vinit' and 'Vinit P' are the same person; without this flag, 'Vinit P' would wrongly show up as a new debutant)."
        >
          <input
            type="checkbox"
            checked={newPlayer.excludeFromFreshLegs}
            onChange={(e) =>
              setNewPlayer((prev) => ({ ...prev, excludeFromFreshLegs: e.target.checked }))
            }
          />
          Exclude Fresh Legs
        </label>
        <label className="player-admin-tracked" title={NEEDS_LOGIN_HINT}>
          <input
            type="checkbox"
            checked={newPlayer.needsLogin}
            onChange={(e) => setNewPlayer((prev) => ({ ...prev, needsLogin: e.target.checked }))}
          />
          Needs login
        </label>
        <button className="btn btn-primary" onClick={addPlayer}>
          Add
        </button>
      </div>

      <div className="player-admin-table-wrap">
        <table className="player-admin-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Availability</th>
              <th>Positions</th>
              {seasonMatches ? (
                <th title={`Matches played in the ${reviewSeason} season.`}>MP {reviewSeason}</th>
              ) : null}
              <th title="Untracked players are left out of stats views (leaderboard, Insights, scorers chart, etc).">
                Tracked
              </th>
              <th title="Keeps this player off the Insights 'Fresh Legs' debutant list. Use it when a rename or name split mid-history could otherwise look like a brand-new debut (e.g. 'Vinit' and 'Vinit P' are the same person; without this flag, 'Vinit P' would wrongly show up as a new debutant).">
                Exclude Fresh Legs
              </th>
              <th title={NEEDS_LOGIN_HINT}>Needs login</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {visibleItems.map((item) => (
              <PlayerAdminRow
                key={item.originalName}
                item={item}
                seasonMatches={getSeasonMatches(seasonMatches, item.originalName)}
                onChange={editRow}
                onSave={saveExistingPlayer}
                onDelete={deleteExistingPlayer}
              />
            ))}
          </tbody>
        </table>
      </div>
      {playersLoading ? <p className="player-admin-help">Refreshing players...</p> : null}
    </div>
  );
};

const PlayerAdminRow = ({ item, seasonMatches, onChange, onSave, onDelete }) => {
  const { originalName, row, dirty, nameLocked } = item;
  const change = (patch) => onChange(originalName, patch);

  return (
    <tr className={dirty ? "player-admin-row-dirty" : undefined}>
      <td>
        <input
          type="text"
          value={row.name}
          aria-label={`Name for ${originalName}`}
          disabled={nameLocked}
          title={
            nameLocked
              ? "Players who need a login can't be renamed here. Use merge_player_name() in SQL so the login stays attached."
              : undefined
          }
          onChange={(e) => change({ name: e.target.value })}
        />
      </td>
      <td>
        <Select
          value={row.groupAvailibility}
          aria-label={`Availability for ${originalName}`}
          onChange={(e) => change({ groupAvailibility: e.target.value })}
        >
          {AVAILABILITY_OPTIONS.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </Select>
      </td>
      <td>
        <input
          type="text"
          value={row.positionsText}
          aria-label={`Positions for ${originalName}`}
          onChange={(e) => change({ positionsText: e.target.value })}
        />
      </td>
      {seasonMatches !== null ? <td>{seasonMatches}</td> : null}
      <td>
        <input
          type="checkbox"
          checked={row.isTracked}
          aria-label={`Tracked: ${originalName}`}
          title="Untracked players are left out of stats views (leaderboard, Insights, scorers chart, etc)."
          onChange={(e) => change({ isTracked: e.target.checked })}
        />
      </td>
      <td>
        <input
          type="checkbox"
          checked={row.excludeFromFreshLegs === true}
          aria-label={`Exclude from Fresh Legs: ${originalName}`}
          title="Keeps this player off the Insights 'Fresh Legs' debutant list. Use it when a rename or name split mid-history could otherwise look like a brand-new debut (e.g. 'Vinit' and 'Vinit P' are the same person; without this flag, 'Vinit P' would wrongly show up as a new debutant)."
          onChange={(e) => change({ excludeFromFreshLegs: e.target.checked })}
        />
      </td>
      <td>
        <input
          type="checkbox"
          checked={row.needsLogin === true}
          aria-label={`Needs login: ${originalName}`}
          title={NEEDS_LOGIN_HINT}
          onChange={(e) => change({ needsLogin: e.target.checked })}
        />
      </td>
      <td className="player-admin-actions">
        <button className="btn btn-primary" onClick={() => onSave(row, originalName)}>
          Update
        </button>
        <button className="btn btn-secondary" onClick={() => onDelete(originalName)}>
          Delete
        </button>
      </td>
    </tr>
  );
};
