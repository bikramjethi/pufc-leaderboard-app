import { useEffect, useMemo, useState } from "react";
import {
  deletePlayerProfile,
  upsertPlayerProfile,
} from "../../services/supabase/data";
import { refreshPlayerProfiles } from "../../services/refreshPlayerProfiles";
import { usePlayerProfiles } from "../../hooks/usePlayerProfiles";

const AVAILABILITY_OPTIONS = ["ALLGAMES", "MIDWEEK", "WEEKEND", "INACTIVE", "ONLOAN"];

const normalizePositions = (value) =>
  String(value || "")
    .split(",")
    .map((pos) => pos.trim().toUpperCase())
    .filter(Boolean);

const EMPTY_NEW_PLAYER = {
  name: "",
  groupAvailibility: "ALLGAMES",
  positionsText: "MID",
  isTracked: true,
  excludeFromFreshLegs: false,
};

export const PlayerAdminPanel = () => {
  const profiles = usePlayerProfiles();
  const [playersLoading, setPlayersLoading] = useState(false);
  const [playersError, setPlayersError] = useState("");
  const [newPlayer, setNewPlayer] = useState(EMPTY_NEW_PLAYER);

  const playerRows = useMemo(
    () =>
      (profiles || []).map((p) => ({
        name: p.name,
        groupAvailibility: p.groupAvailibility || "ALLGAMES",
        positionsText: Array.isArray(p.position) ? p.position.join(", ") : "MID",
        isTracked: p.isTracked !== false,
        excludeFromFreshLegs: p.excludeFromFreshLegs === true,
      })),
    [profiles]
  );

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

  const saveExistingPlayer = async (row, originalName) => {
    setPlayersError("");
    try {
      const nextName = String(row.name || "").trim();
      const prevName = String(originalName || "").trim();
      if (!nextName) {
        throw new Error("Player name is required.");
      }
      await upsertPlayerProfile({
        name: nextName,
        groupAvailibility: row.groupAvailibility,
        position: normalizePositions(row.positionsText),
        isTracked: row.isTracked,
        excludeFromFreshLegs: row.excludeFromFreshLegs,
      });
      if (prevName && prevName.toLowerCase() !== nextName.toLowerCase()) {
        await deletePlayerProfile(prevName);
      }
      await refreshPlayers();
    } catch (e) {
      setPlayersError(e?.message || "Failed to save player.");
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
      await upsertPlayerProfile({
        name: newPlayer.name,
        groupAvailibility: newPlayer.groupAvailibility,
        position: normalizePositions(newPlayer.positionsText),
        isTracked: newPlayer.isTracked,
        excludeFromFreshLegs: newPlayer.excludeFromFreshLegs,
      });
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
        Manage names, positions, availability, tracked flag, and Fresh Legs exclusion.
        Changes are saved to Supabase.
      </p>
      {playersError ? <div className="error-message">{playersError}</div> : null}

      <div className="player-admin-add-row">
        <input
          type="text"
          placeholder="Player name"
          value={newPlayer.name}
          onChange={(e) => setNewPlayer((prev) => ({ ...prev, name: e.target.value }))}
        />
        <select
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
        </select>
        <input
          type="text"
          placeholder="Positions (comma-separated)"
          value={newPlayer.positionsText}
          onChange={(e) =>
            setNewPlayer((prev) => ({ ...prev, positionsText: e.target.value }))
          }
        />
        <label className="player-admin-tracked">
          <input
            type="checkbox"
            checked={newPlayer.isTracked}
            onChange={(e) => setNewPlayer((prev) => ({ ...prev, isTracked: e.target.checked }))}
          />
          Tracked
        </label>
        <label className="player-admin-tracked">
          <input
            type="checkbox"
            checked={newPlayer.excludeFromFreshLegs}
            onChange={(e) =>
              setNewPlayer((prev) => ({ ...prev, excludeFromFreshLegs: e.target.checked }))
            }
          />
          Exclude Fresh Legs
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
              <th>Tracked</th>
              <th>Exclude Fresh Legs</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {playerRows.map((row) => (
              <PlayerAdminRow
                key={row.name}
                row={row}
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

const PlayerAdminRow = ({ row, onSave, onDelete }) => {
  const [draft, setDraft] = useState(row);
  const [originalName, setOriginalName] = useState(row.name);

  useEffect(() => {
    setDraft(row);
    setOriginalName(row.name);
  }, [row]);

  return (
    <tr>
      <td>
        <input
          type="text"
          value={draft.name}
          onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
        />
      </td>
      <td>
        <select
          value={draft.groupAvailibility}
          onChange={(e) => setDraft((prev) => ({ ...prev, groupAvailibility: e.target.value }))}
        >
          {AVAILABILITY_OPTIONS.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </td>
      <td>
        <input
          type="text"
          value={draft.positionsText}
          onChange={(e) => setDraft((prev) => ({ ...prev, positionsText: e.target.value }))}
        />
      </td>
      <td>
        <input
          type="checkbox"
          checked={draft.isTracked}
          onChange={(e) => setDraft((prev) => ({ ...prev, isTracked: e.target.checked }))}
        />
      </td>
      <td>
        <input
          type="checkbox"
          checked={draft.excludeFromFreshLegs === true}
          onChange={(e) =>
            setDraft((prev) => ({ ...prev, excludeFromFreshLegs: e.target.checked }))
          }
        />
      </td>
      <td className="player-admin-actions">
        <button className="btn btn-primary" onClick={() => onSave(draft, originalName)}>
          Update
        </button>
        <button className="btn btn-secondary" onClick={() => onDelete(row.name)}>
          Delete
        </button>
      </td>
    </tr>
  );
};
